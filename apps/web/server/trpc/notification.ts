import { z } from 'zod';
import { createTRPCRouter, clinicScopedProcedure } from './_base';
import { TRPCError } from '@trpc/server';

export const notificationRouter = createTRPCRouter({

  /**
   * Returns notifications for the authenticated user.
   *
   * Scoping is by userId — not clinicId — because notifications are personal
   * (one user's inbox should never be visible to another, even within the same
   * clinic). clinicScopedProcedure still enforces clinic membership to prevent
   * access from a session that has lost its clinic context.
   */
  list: clinicScopedProcedure
    .input(z.object({
      limit: z.number().min(1).max(100).default(50),
      unreadOnly: z.boolean().default(false),
    }))
    .query(async ({ ctx, input }) => {
      const where = {
        userId: ctx.session!.user.id,
        ...(input.unreadOnly ? { isRead: false } : {}),
      };

      return ctx.db.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: input.limit,
      });
    }),

  /**
   * Marks all of the caller's unread notifications as read in bulk.
   *
   * updateMany is scoped strictly to the caller's userId — admins cannot
   * bulk-mark another user's notifications without an explicit audit trail.
   */
  markAllAsRead: clinicScopedProcedure
    .mutation(async ({ ctx }) => {
      return ctx.db.notification.updateMany({
        where: { userId: ctx.session!.user.id, isRead: false },
        data: { isRead: true },
      });
    }),

  /**
   * Marks a single notification as read.
   *
   * Ownership validation is inline (not in middleware) because the Prisma
   * tenant-isolation extension scopes queries by clinicId, not by userId.
   * Without this check, any user in the same clinic could mark a colleague's
   * notification as read — a subtle but real information-hiding violation.
   */
  markAsRead: clinicScopedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const notification = await ctx.db.notification.findUnique({
        where: { id: input.id },
      });

      if (!notification || notification.userId !== ctx.session!.user.id) {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }

      return ctx.db.notification.update({
        where: { id: input.id },
        data: { isRead: true },
      });
    }),

});
