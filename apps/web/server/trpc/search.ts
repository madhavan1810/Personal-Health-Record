import { z } from 'zod';
import { createTRPCRouter, clinicScopedProcedure } from './_base';

export const searchRouter = createTRPCRouter({
  /**
   * Federated search implementation using PostgreSQL Full Text Search
   * (Replacing Meilisearch as per architectural constraints)
   */
  globalSearch: clinicScopedProcedure
    .input(z.object({
      query: z.string().min(1),
      limit: z.number().min(1).max(50).default(10),
    }))
    .query(async ({ ctx, input }) => {
      // In Phase 2, this will use Postgres Full Text Search across
      // Patient, MedicalRecord, and Appointment tables.
      // For now, it returns a stubbed empty result until FTS is configured.
      return {
        results: [],
        query: input.query,
      };
    }),
});
