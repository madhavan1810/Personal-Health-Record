# ADR 0001: Multi-Tenant Scoping and Isolation via Prisma Extension & AsyncLocalStorage

## Status
Accepted

## Context
In a Clinical Health Records (CHR) system, tenant isolation (preventing Clinic A from reading/writing Clinic B's Protected Health Information) is the highest-priority security boundary. 
Historically, developer discipline (adding `.where({ clinicId })` to every query) has proven to be error-prone, resulting in data leaks. We need a system-level regression guard that enforces this boundary automatically.

## Decision
We implement a dynamic Prisma client extension using Node's `AsyncLocalStorage` (`tenantStorage`).
1. A tRPC middleware (`clinicIsolationMiddleware`) reads `session.user.clinicId` and wraps the handler execution inside `tenantStorage.run(clinicId, next)`.
2. The Prisma client is extended using `prisma.$extends` with query rules that intercept all `find`, `create`, `update`, `delete`, and `count` operations on tenant-specific models (defined in a fixed set `TENANT_MODELS`).
3. For read operations, it automatically injects `clinicId` into the `where` clause.
4. For write operations (create/update), it throws an error if the model payload attempts to target a different `clinicId`.
5. Fail-Safe: If `tenantStorage.getStore()` returns `undefined` (meaning the code is executed outside an isolation wrapper), and we are performing a tenant model query, the extension automatically blocks the request unless explicitly marked with a bypass token.

## Consequences
- **Pros**: Reduces developer cognitive load. No chance of forgetting to scope a query to a clinic.
- **Cons**: Overheads on Prisma query rewriting. Direct queries via `$queryRaw` bypass Prisma extensions, requiring manual parameterisation and manual `clinicId` checks (which we enforce in search router).
- **Cons**: `findUnique` operations matching on unique fields (like `id`) will return `null` if the record belongs to another clinic, but we must still perform a post-query check `patient.clinicId !== clinicId` because of a known Prisma behavior where query extensions fail to inject nested `where` clauses into non-relational nested operations or unique keys in older engines.
