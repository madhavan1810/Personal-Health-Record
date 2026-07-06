# scripts/maintenance — Deprecated / Archived

> ⚠️ **DO NOT RUN these scripts against the live codebase.**
> They are preserved here exclusively for historical reference and post-mortem review.
> The problems they addressed have been resolved in the application source code directly.

---

## Context

During early development of the `apps/web` dashboard layer (Phase 2–3), several critical
issues were identified in how Prisma calls were written across server components:

1. **Missing tenant-isolation scope** — direct `prisma.patient.*` calls in server components
   were not wrapped with the `tenantStorage` AsyncLocalStorage context, which meant
   clinic-ID scoping could silently fall through to a `BYPASS_TENANT_ISOLATION` fallback.

2. **Import hygiene** — `tenantStorage` was not imported in files that needed it, causing
   TypeScript build errors once the Prisma middleware enforced the required context.

3. **Regex-wrapped call malformation** — an earlier automated pass introduced double-closing
   parentheses (e.g., `); })`) in certain call sites, breaking the AST and causing
   runtime syntax errors.

These scripts were run **once** as emergency one-shot fixers on a development branch,
reviewed, and then superseded by correct implementations in source. They were **never
intended as reusable utilities**.

---

## Script Inventory

### `patch.mjs`
**Purpose**: Bulk-wrap Prisma model calls across 15 enumerated dashboard page files with
`tenantStorage.run(session?.user?.clinicId, ...)` to enforce per-request tenant context.
Operated on a hardcoded file list and used regex-based AST substitution (fragile).

**Status**: ⛔ DEPRECATED — The call sites have been corrected in source. The
`BYPASS_TENANT_ISOLATION` sentinel string used by this script has been removed from
all production paths.

---

### `patch-doctor.mjs`
**Purpose**: Targeted single-file fix for `apps/web/app/(dashboard)/doctor/patients/[id]/page.tsx`.
Applied the same `tenantStorage.run` wrapping specifically to the `prisma.patient.findUnique`
call that was missed by `patch.mjs` due to a multiline regex mismatch.

**Status**: ⛔ DEPRECATED — Superseded by the correct server-component implementation
in the doctor patient detail page.

---

### `patch-server-components.mjs`
**Purpose**: Recursive filesystem walk of `apps/web/app/` to find **all** `.ts`/`.tsx` files
containing PHI-model Prisma calls and wrap them with `tenantStorage.run`. Broader scope
than `patch.mjs`; used as a sweep after manual review identified further gaps.

**Status**: ⛔ DEPRECATED — All server components now import and use `tenantStorage`
directly. This script should not be run again as it would introduce double-wrapping.

---

### `fix-syntax.mjs`
**Purpose**: Follow-up cleanup pass to fix the malformed `); })` double-paren pattern
introduced by `patch-server-components.mjs`'s regex replacer. Walked the entire
`apps/web/app/` directory and replaced broken paren sequences.

**Status**: ⛔ DEPRECATED — Syntax has been verified clean. Running this again would
be a no-op at best and destructive at worst if call sites are refactored.

---

## Why Are These Still Here?

Deleting these scripts removes the archaeological record of the tenant-isolation
remediation effort. They are kept in `scripts/maintenance/` (rather than in git history
alone) so that:

- Future engineers can understand **what shape the bug took** without having to read
  `git log` archaeology.
- Security auditors can verify that the `BYPASS_TENANT_ISOLATION` sentinel is a
  **development-era artifact**, not a production backdoor.
- The post-mortem trail is preserved alongside the code, not buried in commit messages.

---

*Last touched: Phase 3 remediation sprint. Do not modify.*
