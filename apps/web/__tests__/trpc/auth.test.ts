import { describe, it, expect, vi, beforeEach } from 'vitest';
import { appRouter } from '@/server/trpc/router';

const mockDb = {
  user: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
  $transaction: vi.fn((cb) => cb(mockDb)),
};

// Create a caller with an unauthenticated context
const createCaller = (session: any = null, ip = '127.0.0.1') => {
  return appRouter.createCaller({
    session,
    db: mockDb as any,
    ip,
    userAgent: 'test-agent',
    requestId: 'req-123',
  });
};

describe('Auth Router', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('logout', () => {
    it('rejects an unauthenticated caller', async () => {
      const caller = createCaller(null);
      await expect(caller.auth.logout()).rejects.toThrow();
    });

    it('audit-logs the logout and returns success for an authenticated caller', async () => {
      const session = {
        user: { id: 'user-1', clinicId: 'clinic-1', role: 'DOCTOR' },
      };
      const caller = createCaller(session);

      const result = await caller.auth.logout();

      expect(result).toEqual({ success: true });
      // logout is audited twice by design: once generically by the shared
      // auditMiddleware (_base.ts) applied to every protected mutation, and
      // once explicitly inside the logout handler itself for a dedicated
      // LOGOUT entry. Assert the explicit LOGOUT entry is among the calls
      // rather than assuming a call count of exactly one.
      expect(mockDb.auditLog.create).toHaveBeenCalled();
      const logoutCall = mockDb.auditLog.create.mock.calls.find(
        (call: any[]) => call[0].data.action === 'LOGOUT'
      );
      expect(logoutCall).toBeDefined();
      expect(logoutCall![0].data.userId).toBe('user-1');
    });
  });
});
