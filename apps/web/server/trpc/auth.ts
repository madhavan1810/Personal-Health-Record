import { createTRPCRouter, protectedProcedure, strictPublicProcedure } from './_base';
import { auditLog } from '@/lib/audit';
import { z } from 'zod';
import { TRPCError } from '@trpc/server';

export const authRouter = createTRPCRouter({
  logout: protectedProcedure.mutation(async ({ ctx }) => {
    // Audit log the logout
    await auditLog(ctx.db, {
      userId: ctx.session!.user.id,
      clinicId: ctx.session!.user.clinicId || undefined,
      action: 'LOGOUT',
      resource: 'Auth',
      ipAddress: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return { success: true };
  }),
});

