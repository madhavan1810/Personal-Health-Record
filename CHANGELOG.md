# Changelog

All notable changes to CHR-System will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Versioning follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

---

## [0.5.0] — 2026-07-06

### Added
- Redis dynamic session blacklist (instant revocation check inside tRPC authMiddleware and NextAuth edge middleware).
- Reusable composed tRPC procedures: `adminOrReceptionistProcedure` and `clinicianProcedure` to eliminate redundant inline checks.
- Full-Text Search (FTS) in `searchRouter` via Postgres `$queryRaw` plainto_tsquery.
- Complete unit and integration test coverage for `adminRouter` (`admin.test.ts`) and `vitalsRouter` (`vitals.test.ts`).
- Workspace package resolution aliases in `vitest.config.ts` and global Redis mock in `vitest.setup.ts`.
- Structured Architecture Decision Records (ADRs) at `docs/adr/` documenting tenant isolation, dual-path audit logging, and background QStash job worker processing decisions.
- Private proprietary `LICENSE` file.

### Changed
- Gated Content Security Policy (CSP) `unsafe-eval` script source strictly to `NODE_ENV !== 'production'`.
- Upgraded `generateMRN()` to use a CSPRNG (`crypto.randomBytes(3)`) instead of `Math.random()`.
- Simplified standard `apps/web` build command to `next build` by removing complex inline env overrides.
- Cleaned up root workspaces by deleting the duplicate `.env.example`, `.modified` files, and the mistyped `{apps` folder.
- Replaced hardcoded "MediSafe" email template names with a dynamically fallback APP_NAME template subject.
- Replaced bare tRPC mutation error throws with correct `TRPCError` instance formatting.

### Security
- Revocation delay reduced from 4 hours to instantaneous rejection at edge and API layers.
- Eliminated cross-site scripting exposure via `unsafe-eval` in production CSP headers.
- Eliminated collision risk for new Medical Record Numbers (MRN).

---

## [0.4.0] — Phase 4 Polish & Expansion

### Added
- Tiptap rich-text clinical record editor and viewer (Task 1)
- Admin "Admit Patient" 4-step wizard flow (Task 2)
- PDF export of patient records via server-rendered route (Task 3)
- Email notification system via Resend (Task 4)
- Print-friendly appointment summary page (Task 5)
- QR-code patient ID card generation (Task 6)

---

## [0.3.0] — Phase 3 Full-Stack UI Wiring

### Added
- Patient booking flow (patient-role self-service appointments)
- File attachment uploads via Supabase Storage
- In-app notification system with real-time read/unread state
- Cross-role UI wiring connecting all six RBAC roles to their dashboards

### Security
- Tenant-isolation enforcement retrofitted across all 16 call sites that were missing
  `tenantStorage` context during the initial server-component implementation sprint.
  One-shot patching scripts created, run, and reviewed; results merged into source.
  Scripts archived under `scripts/maintenance/`.

---

## [0.2.0] — Phase 2 Core Clinical Features

### Added
- FS-003: Patient management — Prisma schema, tRPC routers, strict RBAC isolation
- FS-004: Clinical encounters and medical records with AES-256-GCM encrypted notes
- FS-005: AI clinical decision support via Gemini 1.5 Flash

---

## [0.1.0] — Phase 1 Infrastructure

### Added
- FS-001: Authentication (NextAuth v5, JWT + Upstash Redis refresh, TOTP MFA, rate limiting)
- FS-002: RBAC middleware — 6 roles, `protectedProcedure`, clinic-ID scoping
- INFRA-001: PostgreSQL schema (Prisma, Supabase linking, seed data)
- INFRA-002: Cloud infrastructure migration (Supabase, Upstash, Gemini, Resend)
- INFRA-003: OWASP hardening (security headers, CSP, rate limiting, Zod input validation)
- INFRA-004: CI/CD pipeline (GitHub Actions — lint, typecheck, test, build)
- INFRA-005: README rewrite with architecture diagram and screenshots

---

[Unreleased]: https://github.com/Madhavan-dev18/chr-system/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/Madhavan-dev18/chr-system/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Madhavan-dev18/chr-system/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Madhavan-dev18/chr-system/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Madhavan-dev18/chr-system/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Madhavan-dev18/chr-system/releases/tag/v0.1.0
