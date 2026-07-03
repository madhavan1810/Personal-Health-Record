import { z } from 'zod';
import { createTRPCRouter, clinicScopedProcedure } from './_base';
import { TRPCError } from '@trpc/server';
import { auditLog } from '@/lib/audit';
import { supabase } from '@/lib/supabase';

const BUCKET_NAME = 'attachments';

export const attachmentRouter = createTRPCRouter({
  getUploadUrl: clinicScopedProcedure
    .input(z.object({
      patientId: z.string().uuid(),
      filename: z.string().min(1).max(255),
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
      fileSize: z.number().int().min(1).max(10 * 1024 * 1024), // 10MB max
      description: z.string().max(500).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;
      if (!['DOCTOR', 'NURSE', 'LAB_TECH', 'ADMIN'].includes(role)) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only staff can upload attachments' });
      }

      const patient = await ctx.db.patient.findUnique({ where: { id: input.patientId } });
      if (!patient || patient.clinicId !== clinicId || patient.deletedAt) throw new TRPCError({ code: 'NOT_FOUND' });

      // Generate a unique path
      const pathId = crypto.randomUUID();
      const extension = input.filename.split('.').pop() || 'bin';
      const storagePath = `${clinicId}/${patient.id}/${pathId}.${extension}`;

      // Generate upload URL using service role key (bypasses RLS, our TRPC is the gatekeeper)
      const { data, error } = await supabase.storage.from(BUCKET_NAME).createSignedUploadUrl(storagePath);
      if (error || !data) {
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to generate upload URL' });
      }

      const attachment = await (ctx.db as any).attachment.create({
        data: {
          patientId: input.patientId,
          uploadedById: userId,
          clinicId,
          filename: input.filename,
          fileSize: input.fileSize,
          mimeType: input.mimeType,
          storagePath,
          description: input.description,
        },
      });

      await auditLog(ctx.db, {
        userId, clinicId,
        action: 'CREATE', resource: 'Attachment',
        resourceId: attachment.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
        metadata: { filename: input.filename, mimeType: input.mimeType },
      });

      return {
        attachment,
        uploadUrl: data.signedUrl,
      };
    }),

  getDownloadUrl: clinicScopedProcedure
    .input(z.object({
      id: z.string().uuid(),
    }))
    .query(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;

      const attachment = await (ctx.db as any).attachment.findUnique({
        where: { id: input.id },
        include: { patient: { select: { assignedDoctorId: true, userId: true } } },
      });

      if (!attachment || attachment.clinicId !== clinicId || attachment.deletedAt) {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }

      if (role === 'PATIENT' && attachment.patient.userId !== userId) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }
      if (role === 'DOCTOR' && attachment.patient.assignedDoctorId !== userId) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }

      const { data, error } = await supabase.storage.from(BUCKET_NAME).createSignedUrl(attachment.storagePath, 60 * 5); // 5 mins
      if (error || !data) {
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to generate download URL' });
      }

      await auditLog(ctx.db, {
        userId, clinicId,
        action: 'VIEW', resource: 'Attachment',
        resourceId: attachment.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
      });

      return { downloadUrl: data.signedUrl };
    }),

  listByPatient: clinicScopedProcedure
    .input(z.object({
      patientId: z.string().uuid(),
    }))
    .query(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;

      const patient = await ctx.db.patient.findUnique({ where: { id: input.patientId } });
      if (!patient || patient.clinicId !== clinicId || patient.deletedAt) throw new TRPCError({ code: 'NOT_FOUND' });
      
      if (role === 'PATIENT' && patient.userId !== userId) throw new TRPCError({ code: 'FORBIDDEN' });
      if (role === 'DOCTOR' && patient.assignedDoctorId !== userId) throw new TRPCError({ code: 'FORBIDDEN' });

      await auditLog(ctx.db, {
        userId, clinicId,
        action: 'VIEW', resource: 'Attachment(list)',
        resourceId: input.patientId,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
      });

      const attachments = await (ctx.db as any).attachment.findMany({
        where: { patientId: input.patientId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: { uploadedBy: { select: { id: true, email: true } } },
      });

      return { attachments };
    }),

  summarizeWithAI: clinicScopedProcedure
    .input(z.object({
      attachmentId: z.string().uuid(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { role, id: userId, clinicId } = ctx.session!.user;
      if (!['DOCTOR', 'ADMIN', 'NURSE'].includes(role)) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only clinical staff can use AI summaries' });
      }

      const attachment = await (ctx.db as any).attachment.findUnique({
        where: { id: input.attachmentId },
        include: { patient: true },
      });

      if (!attachment || attachment.clinicId !== clinicId || attachment.deletedAt) {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }
      
      if (role === 'DOCTOR' && attachment.patient.assignedDoctorId !== userId) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }

      // 1. Get temp download URL
      const { data: urlData, error: urlError } = await supabase.storage.from(BUCKET_NAME).createSignedUrl(attachment.storagePath, 60);
      if (urlError || !urlData) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to access storage' });

      // 2. Fetch the actual file
      const fileRes = await fetch(urlData.signedUrl);
      if (!fileRes.ok) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to download attachment' });
      
      const buffer = Buffer.from(await fileRes.arrayBuffer());
      const base64Data = buffer.toString('base64');
      
      // 3. Send to Gemini Vision
      const { env } = await import('@/lib/env');
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`;
      
      const payload = {
        contents: [
          {
            role: 'user',
            parts: [
              { text: 'Please summarize this clinical attachment (e.g. lab result, scan). Only extract objective medical findings. Do NOT diagnose.' },
              {
                inlineData: {
                  mimeType: attachment.mimeType,
                  data: base64Data,
                }
              }
            ]
          }
        ],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1024 },
      };

      const aiRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      });

      if (!aiRes.ok) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Gemini Vision failed' });
      
      const aiData = (await aiRes.json()) as any;
      const rawText = aiData.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (!rawText) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'No AI output generated' });

      // 4. Scrub PHI from output
      const { scrubPHI } = await import('@/lib/ai/phi-scrubber');
      const scrubbedText = scrubPHI(rawText);

      await auditLog(ctx.db, {
        userId, clinicId,
        action: 'AI_CALL', resource: 'AttachmentSummary',
        resourceId: attachment.id,
        ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
      });

      return {
        summary: scrubbedText,
        disclaimer: 'AI-generated, not a diagnosis. All findings must be reviewed by the attending physician.',
      };
    }),
});
