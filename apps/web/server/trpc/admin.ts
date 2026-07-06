import { z } from 'zod';
import { createTRPCRouter, adminProcedure } from './_base';
import { auditLog } from '@/lib/audit';
import { TRPCError } from '@trpc/server';
import { Role } from '@chr/db';
import { redis } from '@/lib/redis';

export const adminRouter = createTRPCRouter({
  getDashboardStats: adminProcedure.query(async ({ ctx }) => {
    const { clinicId } = ctx.session!.user;
    const [patients, appointments, users, pendingLabs] = await Promise.all([
      ctx.db.patient.count({ where: { clinicId, deletedAt: null } }),
      ctx.db.appointment.count({ where: { clinicId, status: { in: ['PENDING', 'CONFIRMED'] } } }),
      ctx.db.user.count({ where: { clinicId, deletedAt: null } }),
      ctx.db.labResult.count({ where: { clinicId, status: 'PENDING' } }),
    ]);
    return { patients, appointments, users, pendingLabs };
  }),

  getAuditLogs: adminProcedure
    .input(z.object({
      resource: z.string().optional(),
      userId: z.string().uuid().optional(),
      action: z.string().optional(),
      from: z.string().optional(),
      to: z.string().optional(),
      limit: z.number().int().min(1).max(500).default(100),
      cursor: z.string().optional(),
    }).optional())
    .query(async ({ ctx, input }) => {
      const { clinicId } = ctx.session!.user;
      const logs = await ctx.db.auditLog.findMany({
        where: {
          clinicId,
          ...(input?.resource && { resource: { contains: input.resource } }),
          ...(input?.userId && { userId: input.userId }),
          ...(input?.action && { action: input.action as any }),
          ...(input?.from || input?.to
            ? { timestamp: { ...(input.from && { gte: new Date(input.from) }), ...(input.to && { lte: new Date(input.to) }) } }
            : {}),
          ...(input?.cursor ? { id: { lt: BigInt(input.cursor) } } : {}),
        },
        orderBy: { timestamp: 'desc' },
        take: (input?.limit ?? 100) + 1,
        include: { user: { select: { email: true, role: true } } },
      });

      const hasMore = logs.length > (input?.limit ?? 100);
      if (hasMore) logs.pop();

      return { logs, hasMore, nextCursor: hasMore ? logs.at(-1)?.id.toString() : undefined };
    }),

  listUsers: adminProcedure
    .input(z.object({ role: z.enum(['ADMIN', 'DOCTOR', 'NURSE', 'PATIENT', 'RECEPTIONIST', 'LAB_TECH']).optional() }).optional())
    .query(async ({ ctx, input }) => {
      return ctx.db.user.findMany({
        where: {
          clinicId: ctx.session!.user.clinicId,
          deletedAt: null,
          ...(input?.role ? { role: input.role } : {}),
        },
        select: {
          id: true, email: true, role: true,
          lastLoginAt: true,
          failedLogins: true, lockedUntil: true, createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    }),

  deactivateUser: adminProcedure
    .input(z.object({ userId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { id: actorId, clinicId } = ctx.session!.user;
      if (input.userId === actorId) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Cannot deactivate your own account.',
        });
      }
      const user = await ctx.db.user.update({
        where: { id: input.userId, clinicId },
        data: { deletedAt: new Date() },
      });
      // Blacklist user in Redis for instant revocation
      await redis.set(`blacklist:${input.userId}`, 'true');
      await auditLog(ctx.db, {
        userId: actorId, clinicId,
        action: 'DELETE', resource: 'User',
        resourceId: user.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
      });
      return { success: true };
    }),

  unlockUser: adminProcedure
    .input(z.object({ userId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { id: actorId, clinicId } = ctx.session!.user;
      const user = await ctx.db.user.update({
        where: { id: input.userId, clinicId },
        data: { failedLogins: 0, lockedUntil: null },
      });
      await auditLog(ctx.db, {
        userId: actorId, clinicId,
        action: 'UPDATE', resource: 'User.Unlock',
        resourceId: user.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
      });
      return { success: true };
    }),

  updateUser: adminProcedure
    .input(z.object({
      userId: z.string().uuid(),
      role: z.enum(['ADMIN', 'DOCTOR', 'NURSE', 'PATIENT', 'RECEPTIONIST', 'LAB_TECH']),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id: actorId, clinicId } = ctx.session!.user;
      
      // Security Check: Prevent privilege escalation / self-downgrade by modifying own role
      if (input.userId === actorId) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Cannot modify your own role.',
        });
      }

      const user = await ctx.db.user.update({
        where: { id: input.userId, clinicId },
        data: { role: input.role },
      });
      // Update dynamic role in Redis for instant effect
      await redis.set(`user:role:${input.userId}`, input.role);

      await auditLog(ctx.db, {
        userId: actorId, clinicId,
        action: 'UPDATE', resource: 'User.Role',
        resourceId: user.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
        metadata: { newRole: input.role },
      });

      return { success: true, user };
    }),

  assignDoctorToPatient: adminProcedure
    .input(z.object({
      patientId: z.string().uuid(),
      doctorId: z.string().uuid(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id: actorId, clinicId } = ctx.session!.user;

      // Validate doctor exists and is a DOCTOR in this clinic
      const doctor = await ctx.db.user.findFirst({
        where: { id: input.doctorId, clinicId, role: 'DOCTOR', deletedAt: null },
      });

      if (!doctor) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid doctor assignment.' });
      }

      const patient = await ctx.db.patient.update({
        where: { id: input.patientId, clinicId, deletedAt: null },
        data: { assignedDoctorId: input.doctorId },
      });

      await auditLog(ctx.db, {
        userId: actorId, clinicId,
        action: 'UPDATE', resource: 'Patient.AssignedDoctor',
        resourceId: patient.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
        metadata: { newDoctorId: input.doctorId },
      });

      return { success: true };
    }),

  assignNurseToDoctor: adminProcedure
    .input(z.object({
      nurseId: z.string().uuid(),
      doctorId: z.string().uuid(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id: actorId, clinicId } = ctx.session!.user;

      // Validate both users exist in clinic with correct roles
      const [doctor, nurse] = await Promise.all([
        ctx.db.user.findFirst({ where: { id: input.doctorId, clinicId, role: 'DOCTOR', deletedAt: null } }),
        ctx.db.user.findFirst({ where: { id: input.nurseId, clinicId, role: 'NURSE', deletedAt: null } }),
      ]);

      if (!doctor || !nurse) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid doctor or nurse assignment.' });
      }

      // Define an interface to bypass stale Prisma client types due to EPERM lock on dev server
      interface ExtendedDb {
        staffAssignment: {
          upsert: (args: any) => Promise<any>;
        };
      }
      const db = ctx.db as unknown as ExtendedDb;

      // Upsert the assignment to handle duplicate safely
      const assignment = await db.staffAssignment.upsert({
        where: { doctorId_nurseId: { doctorId: input.doctorId, nurseId: input.nurseId } },
        update: {},
        create: {
          doctorId: input.doctorId,
          nurseId: input.nurseId,
          clinicId,
        },
      });

      await auditLog(ctx.db, {
        userId: actorId, clinicId,
        action: 'CREATE', resource: 'StaffAssignment',
        resourceId: assignment.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
        metadata: { doctorId: input.doctorId, nurseId: input.nurseId },
      });

      return { success: true, assignment };
    }),
});
