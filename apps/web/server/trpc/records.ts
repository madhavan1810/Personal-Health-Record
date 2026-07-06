import { z } from 'zod';
import { createTRPCRouter, clinicScopedProcedure, assertPatientAccess } from './_base';
import { TRPCError } from '@trpc/server';
import { auditLog } from '@/lib/audit';
import { encryptRecord, decryptRecord } from '@chr/crypto';
import { env } from '@/lib/env';
import { getLogger } from '@/lib/logger';

const log = getLogger('records');

const CreateRecordSchema = z.object({
  patientId: z.string().uuid(),
  recordType: z.enum(['SOAP_NOTE', 'CONSULTATION', 'PROGRESS_NOTE', 'DISCHARGE_SUMMARY', 'REFERRAL', 'PROCEDURE_NOTE']),
  content: z.string().min(10).max(50000),
  diagnosisCodes: z.array(z.string().regex(/^[A-Z]\d{2}(?:\.\d{1,4})?$/, 'Must be valid ICD-10 code')).max(20).default([]),
});

export const recordsRouter = createTRPCRouter({
  create: clinicScopedProcedure
    .input(CreateRecordSchema)
    .mutation(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;

      const roleRecordMap: Record<string, string[]> = {
        DOCTOR: ['SOAP_NOTE', 'CONSULTATION', 'PROGRESS_NOTE', 'DISCHARGE_SUMMARY', 'REFERRAL', 'PROCEDURE_NOTE'],
        NURSE: ['PROGRESS_NOTE', 'PROCEDURE_NOTE'],
        ADMIN: ['DISCHARGE_SUMMARY', 'REFERRAL'],
      };

      if (!roleRecordMap[role] || !roleRecordMap[role].includes(input.recordType)) {
        throw new TRPCError({ code: 'FORBIDDEN', message: `Role ${role} is not authorized to author ${input.recordType}.` });
      }

      const patient = await ctx.db.patient.findUnique({ where: { id: input.patientId } });
      if (!patient || patient.clinicId !== clinicId || patient.deletedAt) throw new TRPCError({ code: 'NOT_FOUND' });
      assertPatientAccess(ctx.session!.user, patient);

      const { ciphertext, iv, authTag } = encryptRecord(input.content);

      const record = await ctx.db.$transaction(async (tx: any) => {
        return tx.medicalRecord.create({
          data: {
            patientId: input.patientId,
            doctorId: userId,
            recordType: input.recordType,
            encryptedContent: new Uint8Array(ciphertext),
            iv: new Uint8Array(iv),
            authTag: new Uint8Array(authTag),
            diagnosisCodes: input.diagnosisCodes,
            clinicId,
          },
        });
      });

      await auditLog(ctx.db, {
        userId, clinicId,
        action: 'CREATE', resource: 'MedicalRecord',
        resourceId: record.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
        metadata: { recordType: input.recordType, diagnosisCodes: input.diagnosisCodes },
      });

      return { id: record.id, createdAt: record.createdAt };
    }),

  listByPatient: clinicScopedProcedure
    .input(z.object({ patientId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;

      const patient = await ctx.db.patient.findUnique({ where: { id: input.patientId } });
      if (!patient || patient.clinicId !== clinicId || patient.deletedAt) throw new TRPCError({ code: 'NOT_FOUND' });
      assertPatientAccess(ctx.session!.user, patient);

      const records = await ctx.db.medicalRecord.findMany({
        where: { patientId: input.patientId, clinicId, deletedAt: null },
        select: {
          id: true, recordType: true, diagnosisCodes: true, createdAt: true, version: true,
          doctor: { select: { id: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      await auditLog(ctx.db, {
        userId, clinicId,
        action: 'VIEW', resource: 'MedicalRecord(list)',
        resourceId: input.patientId,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
      });

      return records;
    }),

  getDecryptedContent: clinicScopedProcedure
    .input(z.object({ recordId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;

      const record = await ctx.db.medicalRecord.findUnique({
        where: { id: input.recordId },
        include: { patient: true },
      });

      if (!record || record.clinicId !== clinicId || record.deletedAt) throw new TRPCError({ code: 'NOT_FOUND' });
      assertPatientAccess(ctx.session!.user, record.patient);

      let plaintext: string;
      try {
        plaintext = decryptRecord(Buffer.from(record.encryptedContent), Buffer.from(record.iv), Buffer.from(record.authTag));
      } catch {
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Decryption failed — record may be corrupted.' });
      }

      await auditLog(ctx.db, {
        userId, clinicId,
        action: 'VIEW', resource: 'MedicalRecord(decrypt)',
        resourceId: record.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
      });

      return {
        id: record.id,
        recordType: record.recordType,
        content: plaintext,
        diagnosisCodes: record.diagnosisCodes,
        createdAt: record.createdAt,
        doctor: { id: record.doctorId },
      };
    }),

  enqueuePdfExport: clinicScopedProcedure
    .input(z.object({ recordId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;

      const record = await ctx.db.medicalRecord.findUnique({
        where: { id: input.recordId },
        include: { patient: true }
      });

      if (!record || record.clinicId !== clinicId || record.deletedAt) throw new TRPCError({ code: 'NOT_FOUND' });
      if (role !== 'ADMIN' && record.doctorId !== userId) {
        // Enforce basic read access if user is not author, then verify patient ownership
        assertPatientAccess(ctx.session!.user, record.patient);
      }

      // Audit Log
      await auditLog(ctx.db, {
        userId,
        clinicId,
        action: 'EXPORT',
        resource: 'MedicalRecord.PDF',
        resourceId: record.id,
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });

      const qstashUrl = env.UPSTASH_QSTASH_URL;
      const workerUrl = env.WORKER_WEBHOOK_URL;

      try {
        if (env.UPSTASH_QSTASH_TOKEN) {
          await fetch(`${qstashUrl}${workerUrl}`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${env.UPSTASH_QSTASH_TOKEN}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ recordId: record.id, userId, clinicId }),
          });
        } else {
          // Development: fire-and-forget to local worker
          fetch(workerUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ recordId: record.id, userId, clinicId }),
          }).catch((err) => log.error({ err }, 'Local worker fire-and-forget failed'));
        }
      } catch (e) {
        log.error({ err: e, recordId: record.id }, 'Failed to dispatch QStash job');
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to enqueue export job' });
      }

      return { success: true };
    }),
});
