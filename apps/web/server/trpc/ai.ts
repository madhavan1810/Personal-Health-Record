import { z } from 'zod';
import { createTRPCRouter } from './_base';
import { strictProcedure } from './_base';
import { TRPCError } from '@trpc/server';
import { auditLog } from '@/lib/audit';
import { analyzeSymptoms } from '@/lib/ai/gemini';

export const aiRouter = createTRPCRouter({
  analyzeClinicalNote: strictProcedure
    .input(z.object({
      patientId: z.string().uuid(),
      clinicalNote: z.string().min(50).max(10000),
    }))
    .mutation(async ({ ctx, input }) => {
      throw new TRPCError({
        code: 'NOT_IMPLEMENTED',
        message: 'AI CDS analysis has been temporarily disabled pending enterprise DLP integration to ensure strict HIPAA compliance.'
      });
    }),
});
