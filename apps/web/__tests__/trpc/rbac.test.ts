import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import { createTRPCRouter, clinicScopedProcedure } from '@/server/trpc/_base';
import { TRPCError } from '@trpc/server';

const mockDb = {
  auditLog: {
    create: vi.fn(),
  },
};

const testRouter = createTRPCRouter({
  testProtected: clinicScopedProcedure
    .input(z.object({ name: z.string() }))
    .query(({ ctx, input }) => {
      return { success: true, user: ctx.session.user, input };
    }),
});

const createCaller = (session: any = null, ip = '127.0.0.1') => {
  return testRouter.createCaller({
    session,
    db: mockDb as any,
    req: {} as any,
    res: {} as any,
    ip,
    userAgent: 'test-agent',
    requestId: 'req-123',
  });
};

describe('RBAC Middleware', () => {
  it('rejects unauthenticated calls', async () => {
    const caller = createCaller(null);
    await expect(caller.testProtected({ name: 'test' })).rejects.toThrow('You must be logged in.');
  });

  it('allows authenticated calls with valid clinicId', async () => {
    const session = {
      user: {
        id: 'user-1',
        email: 'doctor@clinic.com',
        role: 'DOCTOR',
        clinicId: 'clinic-1',
      },
      expires: new Date(Date.now() + 100000).toISOString(),
    };
    
    const caller = createCaller(session);
    const result = await caller.testProtected({ name: 'test' });
    expect(result.success).toBe(true);
    expect(result.user.clinicId).toBe('clinic-1');
  });

  it('rejects users without a clinicId for clinic-scoped procedures', async () => {
    const session = {
      user: {
        id: 'user-2',
        email: 'systemadmin@global.com',
        role: 'SYSTEM_ADMIN',
        clinicId: null, // No clinic assigned
      },
      expires: new Date(Date.now() + 100000).toISOString(),
    };
    
    const caller = createCaller(session);
    await expect(caller.testProtected({ name: 'test' })).rejects.toThrowError(
      new TRPCError({ code: 'FORBIDDEN', message: 'This action requires a clinic context.' })
    );
  });
});
