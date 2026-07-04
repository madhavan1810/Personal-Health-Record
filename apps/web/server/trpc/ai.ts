import { z } from 'zod';
import { createTRPCRouter, clinicScopedProcedure } from './_base';
import { TRPCError } from '@trpc/server';
import { auditLog } from '@/lib/audit';
import { analyzeSymptoms } from '@/lib/ai/gemini';
import { encryptRecord } from '@chr/crypto';

export const aiRouter = createTRPCRouter({
  analyzeClinicalNote: clinicScopedProcedure
    .input(z.object({
      patientId: z.string().uuid(),
      clinicalNote: z.string().min(50).max(10000),
    }))
    .mutation(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;

      if (!['DOCTOR', 'NURSE'].includes(role)) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only clinical staff can use AI tools.' });
      }

      const patient = await ctx.db.patient.findUnique({ where: { id: input.patientId } });
      if (!patient || patient.clinicId !== clinicId || patient.deletedAt) throw new TRPCError({ code: 'NOT_FOUND' });

      if (role === 'DOCTOR' && patient.assignedDoctorId !== userId) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Patient not assigned to you.' });
      }
      if (role === 'NURSE' && patient.assignedNurseId !== userId) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Patient not assigned to you.' });
      }

      // 1. Call Gemini CDS
      let aiResult;
      try {
        aiResult = await analyzeSymptoms(input.clinicalNote);
      } catch (error: any) {
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: `AI analysis failed: ${error.message}` });
      }

      // 2. Encrypt the result
      const jsonResult = JSON.stringify(aiResult);
      const { ciphertext, iv, authTag } = encryptRecord(jsonResult);

      // 3. Store as AI_SUMMARY
      const record = await ctx.db.medicalRecord.create({
        data: {
          patientId: input.patientId,
          doctorId: userId,
          recordType: 'AI_SUMMARY',
          encryptedContent: Buffer.from(ciphertext),
          iv: Buffer.from(iv),
          authTag: Buffer.from(authTag),
          clinicId,
        }
      });

      // 4. Create Notification
      const emergent = aiResult.differentials.find((d: any) => d.urgency === 'EMERGENT');
      const urgent = aiResult.differentials.find((d: any) => d.urgency === 'URGENT');
      const highestUrgencyDiff = emergent || urgent;
      
      const hasCriticalFinding = aiResult.red_flags.length > 0 || !!highestUrgencyDiff;

      if (hasCriticalFinding) {
        let alertMessage = `CDS flagged `;
        if (highestUrgencyDiff) {
          alertMessage += `${highestUrgencyDiff.diagnosis} (${highestUrgencyDiff.urgency})`;
        } else if (aiResult.red_flags.length > 0) {
          alertMessage += `Red Flag: ${aiResult.red_flags[0]}`;
        }
        alertMessage += ` for ${patient.firstName} ${patient.lastName} — review immediately.`;

        await ctx.db.notification.create({
          data: {
            userId,
            clinicId,
            title: 'AI Flagged Critical Finding',
            message: alertMessage,
            type: 'AI_CRITICAL_FLAG',
            link: `/patient/${patient.id}/records`
          }
        });
      } else {
        await ctx.db.notification.create({
          data: {
            userId,
            clinicId,
            title: 'AI Analysis Complete',
            message: `CDS analysis for patient ${patient.firstName} ${patient.lastName} is ready for review.`,
            type: 'SYSTEM',
            link: `/patient/${patient.id}/records`
          }
        });
      }

      // 5. Audit Log
      await auditLog(ctx.db, {
        userId,
        clinicId,
        action: 'AI_CALL',
        resource: 'MedicalRecord.AI',
        resourceId: record.id,
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });

      return { success: true, recordId: record.id };
    }),
});
