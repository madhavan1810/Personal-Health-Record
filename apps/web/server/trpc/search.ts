import { z } from 'zod';
import { createTRPCRouter, clinicScopedProcedure } from './_base';

type SearchResultType = 'PATIENT' | 'APPOINTMENT';

interface SearchResult {
  type: SearchResultType;
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

export const searchRouter = createTRPCRouter({
  /**
   * Global search using PostgreSQL Full Text Search.
   *
   * Searches across Patient (firstName, lastName, mrn, phone, email)
   * and Appointment (appointmentType, status, patient name).
   *
   * Results are scoped to the caller's clinic (clinicId injected by the
   * tenant isolation middleware). All dynamic values are passed as
   * parameterised Prisma bindings — no raw string interpolation.
   */
  globalSearch: clinicScopedProcedure
    .input(z.object({
      query: z.string().min(1).max(200),
      limit: z.number().min(1).max(50).default(10),
    }))
    .query(async ({ ctx, input }) => {
      const { clinicId } = ctx.session!.user;
      // Strip chars that break plainto_tsquery; return early if nothing left
      const safeQuery = input.query.replace(/[^a-zA-Z0-9\s\-]/g, ' ').trim();
      if (!safeQuery) return { results: [], query: input.query, total: 0 };

      // Patient FTS
      const patients = await ctx.db.$queryRaw<
        Array<{ id: string; firstName: string; lastName: string; mrn: string; phone: string | null }>
      >`
        SELECT id, "firstName", "lastName", mrn, phone
        FROM patients
        WHERE "clinicId" = ${clinicId}::uuid
          AND "deletedAt" IS NULL
          AND to_tsvector('english',
                "firstName" || ' ' || "lastName" || ' ' || mrn
                || ' ' || COALESCE(phone, '') || ' ' || COALESCE(email, ''))
              @@ plainto_tsquery('english', ${safeQuery})
        ORDER BY ts_rank(
          to_tsvector('english', "firstName" || ' ' || "lastName" || ' ' || mrn
            || ' ' || COALESCE(phone, '') || ' ' || COALESCE(email, '')),
          plainto_tsquery('english', ${safeQuery})
        ) DESC
        LIMIT ${input.limit}
      `;

      // Appointment FTS
      const appointments = await ctx.db.$queryRaw<
        Array<{ id: string; appointmentType: string; status: string; scheduledStart: Date; patientFirst: string | null; patientLast: string | null }>
      >`
        SELECT a.id, a."appointmentType", a.status, a."scheduledStart",
               p."firstName" AS "patientFirst", p."lastName" AS "patientLast"
        FROM appointments a
        LEFT JOIN patients p ON a."patientId" = p.id
        WHERE a."clinicId" = ${clinicId}::uuid
          AND to_tsvector('english',
                a."appointmentType" || ' ' || a.status
                || ' ' || COALESCE(p."firstName", '') || ' ' || COALESCE(p."lastName", ''))
              @@ plainto_tsquery('english', ${safeQuery})
        ORDER BY ts_rank(
          to_tsvector('english', a."appointmentType" || ' ' || a.status
            || ' ' || COALESCE(p."firstName", '') || ' ' || COALESCE(p."lastName", '')),
          plainto_tsquery('english', ${safeQuery})
        ) DESC
        LIMIT ${input.limit}
      `;

      const results: SearchResult[] = [
        ...patients.map((p) => ({
          type: 'PATIENT' as const,
          id: p.id,
          title: `${p.firstName} ${p.lastName}`,
          subtitle: `MRN: ${p.mrn}${p.phone ? ` · ${p.phone}` : ''}`,
          url: `/doctor/patients/${p.id}`,
        })),
        ...appointments.map((a) => ({
          type: 'APPOINTMENT' as const,
          id: a.id,
          title: `${a.appointmentType.replace(/_/g, ' ')} — ${a.status}`,
          subtitle: `${a.patientFirst ?? ''} ${a.patientLast ?? ''} · ${new Date(a.scheduledStart).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`.trim(),
          url: `/receptionist/appointments/${a.id}`,
        })),
      ];

      return { results: results.slice(0, input.limit), query: input.query, total: results.length };
    }),
});
