# Pass 2 — Hygiene + Tests + Documentation

## Files to Change
- [x] `server/trpc/search.ts` — Implement real Postgres FTS (Flaw 6)
- [x] `server/trpc/patient.ts` — Fix hardcoded "MediSafe" email (Flaw 7)
- [x] `server/trpc/notification.ts` — Improve comments (Flaw 13)
- [x] `apps/web/app/(dashboard)/nurse/page.tsx` — Wire to real tRPC (Flaw 10)
- [x] `server/trpc/nurse.ts` — Add getStats procedure (Flaw 10)
- [x] `server/trpc/router.ts` — Register nurse router (Flaw 10)
- [x] `README.md` — Fix CI Mermaid diagram (Flaw 12)
- [x] `__tests__/trpc/rbac.test.ts` — Test real routers (Flaw 15)
- [x] `__tests__/trpc/admin.test.ts` — New admin test file (Flaw 16)
- [x] `__tests__/trpc/vitals.test.ts` — New vitals test file (Flaw 16)
- [x] `docs/adr/` — Create 3 ADR documents (Flaw 14)
- [x] `LICENSE` — Add LICENSE file (Flaw 20)
- [x] `apps/web/package.json` — Simplify build script (Flaw 21)
- [x] Delete `{apps` directory (Flaw 22)
- [x] Delete root `.env.example`, canonicalize apps/web one (Flaw 23)
- [x] Delete `.modified` artefact (Flaw 24)
