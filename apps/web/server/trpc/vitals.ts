import { z } from 'zod';
import { createTRPCRouter, clinicScopedProcedure, adminProcedure, assertPatientAccess } from './_base';
import { TRPCError } from '@trpc/server';
import { auditLog } from '@/lib/audit';

const RecordVitalsSchema = z.object({
  patientId: z.string().uuid(),
  bpSystolic: z.number().int().min(40).max(300).optional(),
  bpDiastolic: z.number().int().min(20).max(200).optional(),
  heartRate: z.number().int().min(20).max(300).optional(),
  spo2: z.number().int().min(50).max(100).optional(),
  temperatureF: z.number().min(85).max(115).optional(),
  respiratoryRate: z.number().int().min(4).max(60).optional(),
  weightKg: z.number().min(0.5).max(600).optional(),
  heightCm: z.number().min(30).max(250).optional(),
  notes: z.string().max(2000).optional(),
});

export const vitalsRouter = createTRPCRouter({
  record: clinicScopedProcedure
    .input(RecordVitalsSchema)
    .mutation(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;

      if (!['DOCTOR', 'NURSE', 'ADMIN'].includes(role)) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Unauthorized to record vitals.' });
      }

      const patient = await ctx.db.patient.findUnique({ where: { id: input.patientId } });
      if (!patient || patient.clinicId !== clinicId || patient.deletedAt) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Patient not found.' });
      }
      assertPatientAccess(ctx.session!.user, patient);

      // Critical vital threshold detection
      const thresholds = await ctx.db.vitalThreshold.findMany({ where: { clinicId } });
      const criticalFlags: string[] = [];

      const checkThreshold = (name: string, val: number | undefined | null, defaultMin: number | null, defaultMax: number | null, label: string) => {
        if (val === undefined || val === null) return;
        const t = thresholds.find(t => t.vitalName === name);
        const min = t?.minVal ?? defaultMin;
        const max = t?.maxVal ?? defaultMax;

        if (min !== null && val < min) criticalFlags.push(`${label} critically low: ${val}`);
        if (max !== null && val > max) criticalFlags.push(`${label} critically high: ${val}`);
      };

      checkThreshold('spo2', input.spo2, 90, null, 'SpO2');
      checkThreshold('heartRate', input.heartRate, null, 150, 'HR');
      checkThreshold('bpSystolic', input.bpSystolic, null, 180, 'BP Systolic');
      checkThreshold('temperatureF', input.temperatureF, null, 104, 'Temp');

      const vitals = await ctx.db.vitals.create({
        data: { ...input, recordedById: userId, clinicId },
      });

      await auditLog(ctx.db, {
        userId, clinicId,
        action: 'CREATE', resource: 'Vitals',
        resourceId: vitals.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
        metadata: { criticalFlags },
      });

      // Create critical alert notification if needed
      if (criticalFlags.length > 0 && patient.assignedDoctorId) {
        await ctx.db.notification.create({
          data: {
            userId: patient.assignedDoctorId,
            clinicId,
            type: 'VITAL_ALERT',
            title: '⚠️ Critical Vitals Recorded',
            message: criticalFlags.join('; '),
            link: `/doctor/patients/${patient.id}`,
          },
        });
      }

      return { ...vitals, criticalFlags };
    }),

  listByPatient: clinicScopedProcedure
    .input(z.object({
      patientId: z.string().uuid(),
      limit: z.number().min(1).max(100).default(30),
    }))
    .query(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;

      const patient = await ctx.db.patient.findUnique({ where: { id: input.patientId } });
      if (!patient || patient.clinicId !== clinicId || patient.deletedAt) {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }
      assertPatientAccess(ctx.session!.user, patient);

      const vitals = await ctx.db.vitals.findMany({
        where: { patientId: input.patientId },
        orderBy: { recordedAt: 'desc' },
        take: input.limit,
        include: { recordedBy: { select: { id: true, email: true } } },
      });

      await auditLog(ctx.db, {
        userId, clinicId,
        action: 'VIEW', resource: 'Vitals',
        resourceId: input.patientId,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
      });

      return vitals;
    }),

  listThresholds: clinicScopedProcedure.query(async ({ ctx }) => {
    return ctx.db.vitalThreshold.findMany({ where: { clinicId: ctx.session!.user.clinicId } });
  }),

  setThreshold: adminProcedure
    .input(z.object({
      vitalName: z.string().min(1),
      minVal: z.number().nullable(),
      maxVal: z.number().nullable(),
    }))
    .mutation(async ({ ctx, input }) => {
      const clinicId = ctx.session!.user.clinicId;
      const threshold = await ctx.db.vitalThreshold.upsert({
        where: { clinicId_vitalName: { clinicId, vitalName: input.vitalName } },
        update: { minVal: input.minVal, maxVal: input.maxVal },
        create: { clinicId, vitalName: input.vitalName, minVal: input.minVal, maxVal: input.maxVal },
      });
      await auditLog(ctx.db, {
        userId: ctx.session!.user.id,
        clinicId,
        action: 'UPDATE',
        resource: 'VitalThreshold',
        resourceId: threshold.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
      });
      return threshold;
    }),
});
