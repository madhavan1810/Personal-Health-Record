<div align="center">

# 🏥 CHR System
### Clinical Health Records — Multi-Tenant EHR Platform

*A HIPAA-aligned Electronic Health Record system built as a production-shaped monorepo*

[![CI](https://github.com/Madhavan-dev18/chr-system/actions/workflows/ci.yml/badge.svg)](https://github.com/Madhavan-dev18/chr-system/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)
![tRPC](https://img.shields.io/badge/tRPC-v11-2596BE?logo=trpc)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma)
![NextAuth](https://img.shields.io/badge/NextAuth-v5-purple)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript)
![License](https://img.shields.io/badge/license-Private-lightgrey)

</div>

---

## 📖 Table of Contents

- [🏥 CHR System](#-chr-system)
    - [Clinical Health Records — Multi-Tenant EHR Platform](#clinical-health-records--multi-tenant-ehr-platform)
  - [📖 Table of Contents](#-table-of-contents)
  - [🩺 What This Is](#-what-this-is)
  - [🧱 Tech Stack](#-tech-stack)
  - [📂 Monorepo Layout](#-monorepo-layout)
  - [🏗️ System Architecture](#️-system-architecture)
  - [🔐 Multi-Tenant Isolation Model](#-multi-tenant-isolation-model)
  - [🗃️ Data Model](#️-data-model)
  - [👥 Roles \& Permissions](#-roles--permissions)
  - [🔄 Request Lifecycle (tRPC call)](#-request-lifecycle-trpc-call)
  - [📄 Background Jobs (PDF Export)](#-background-jobs-pdf-export)
  - [🤖 AI Clinical Decision Support](#-ai-clinical-decision-support)
  - [🛡️ Security Architecture](#️-security-architecture)
  - [💻 Local Development](#-local-development)
    - [Demo credentials (after seed)](#demo-credentials-after-seed)
    - [Generating secrets](#generating-secrets)
  - [✅ Testing](#-testing)
  - [🔁 CI/CD](#-cicd)
  - [🚀 Deployment](#-deployment)
    - [Vercel (recommended for `apps/web`)](#vercel-recommended-for-appsweb)
    - [`apps/worker` (Railway / Fly / any long-running Node host)](#appsworker-railway--fly--any-long-running-node-host)
  - [⚠️ Known Limitations — Honest Status](#️-known-limitations--honest-status)

---

## 🩺 What This Is

CHR System is a multi-tenant SaaS EHR — one deployment, many clinics, each clinic's data
cryptographically and structurally isolated from every other clinic's. It covers the
core clinical workflow end to end: patient registration → appointments → vitals →
SOAP notes → prescriptions → lab orders → AI-assisted differential diagnosis → PDF
export → audit trail.

It is built as an **npm-workspaces monorepo**, not a single Next.js app — the
background PDF-export worker and the web app are separate deployable services sharing
typed packages (`db`, `crypto`, `pdf`).

---

## 🧱 Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Framework | **Next.js 15** (App Router, React Server Components) | Server Components fetch tenant-scoped data directly from Prisma with zero client-side data leakage |
| API | **tRPC v11** + React Query v5 | End-to-end typed API — no schema drift between client and server |
| Database | **PostgreSQL** (Supabase) + **Prisma ORM** with a global tenant-scoping extension | See [Multi-Tenant Isolation Model](#-multi-tenant-isolation-model) |
| Auth | **NextAuth v5** (JWT sessions, Credentials provider) | Account lockout after 5 failed attempts, Redis-backed |
| Cache / Rate Limit | **Upstash Redis** | Edge + tRPC-layer rate limiting, audit-log dead-letter queue |
| AI | **Google Gemini** (`gemini-1.5-flash`) | Clinical Decision Support — structured differential diagnosis, never a raw diagnosis |
| Encryption | **AES-256-GCM** | All `MedicalRecord.encryptedContent` at rest, IV + AuthTag stored alongside ciphertext |
| Background jobs | **Upstash QStash** → Express worker (`apps/worker`) | Decouples slow PDF rendering from the request/response cycle |
| Styling | **Tailwind CSS v3** — neumorphic design system | Consistent soft-UI language across every dashboard |
| Testing | **Vitest** | Unit + integration tests, run against a real Postgres service in CI |

---

## 📂 Monorepo Layout

```
chr-system/
├── apps/
│   ├── web/                          # Next.js 15 application
│   │   ├── app/
│   │   │   ├── (auth)/login/         # Public auth routes
│   │   │   ├── (dashboard)/          # Role-scoped dashboards (RSC, tenant-scoped)
│   │   │   │   ├── admin/            # Clinic-wide management
│   │   │   │   ├── doctor/           # Patient charts, prescriptions, AI CDS
│   │   │   │   ├── nurse/            # Assigned-patient vitals
│   │   │   │   ├── receptionist/     # Registration, booking
│   │   │   │   ├── lab/              # Lab order queue
│   │   │   │   └── patient/          # Read-only patient portal
│   │   │   └── api/                  # tRPC handler, NextAuth, QStash webhook, print routes
│   │   ├── components/               # Client + server components
│   │   ├── lib/                      # auth, prisma (+ tenant extension), redis, audit, ai/gemini
│   │   ├── server/trpc/              # One router file per domain (patient, records, ai, lab...)
│   │   └── __tests__/                # Vitest: unit (lib/) + integration (trpc/)
│   └── worker/                       # Standalone Express service — PDF export consumer
│       └── src/index.ts              # QStash webhook → decrypt → render → upload → notify
├── packages/
│   ├── db/                           # Prisma schema (single source of truth) + seed script
│   ├── crypto/                       # AES-256-GCM encrypt/decrypt helpers
│   └── pdf/                          # @react-pdf/renderer document templates
└── .github/workflows/ci.yml          # Typecheck → build → db push → test, on every push
```

---

## 🏗️ System Architecture

```mermaid
flowchart TB
    subgraph Client["Browser"]
        UI["Next.js UI<br/>(Server + Client Components)"]
    end

    subgraph Web["apps/web — Next.js 15"]
        RSC["Server Components<br/>(direct Prisma reads, tenant-scoped)"]
        TRPC["tRPC Routers<br/>(mutations + client-fetched queries)"]
        AUTH["NextAuth v5<br/>JWT Session"]
    end

    subgraph Data["Data Layer"]
        PRISMA["Prisma Client Extension<br/>AsyncLocalStorage clinicId injection"]
        PG[("PostgreSQL<br/>(Supabase)")]
        REDIS[("Upstash Redis<br/>rate limits + audit DLQ")]
    end

    subgraph External["External Services"]
        GEMINI["Google Gemini<br/>Clinical Decision Support"]
        QSTASH["Upstash QStash<br/>job queue"]
        SUPA["Supabase Storage<br/>generated PDFs"]
    end

    subgraph Worker["apps/worker — Express"]
        WK["PDF Export Consumer<br/>decrypt → render → upload"]
    end

    UI -->|"HTTPS"| RSC
    UI -->|"tRPC batch link"| TRPC
    RSC --> AUTH
    TRPC --> AUTH
    RSC --> PRISMA
    TRPC --> PRISMA
    PRISMA --> PG
    TRPC -->|"rate limit + audit"| REDIS
    TRPC -->|"PHI-scrubbed note"| GEMINI
    TRPC -->|"enqueue export job"| QSTASH
    QSTASH -->|"signed webhook"| WK
    WK --> PG
    WK -->|"upload PDF"| SUPA
    WK -->|"notification"| PG

    style PRISMA fill:#4A90D9,color:#fff
    style GEMINI fill:#FF6B35,color:#fff
    style WK fill:#27AE60,color:#fff
```

---

## 🔐 Multi-Tenant Isolation Model

Every clinic's data lives in the same tables, distinguished by `clinicId`. Isolation is
enforced **once, centrally**, via a Prisma Client Extension keyed off Node's
`AsyncLocalStorage` — not repeated by hand in every query.

```mermaid
sequenceDiagram
    participant Page as Server Component / tRPC procedure
    participant Guard as Auth Guard
    participant Store as tenantStorage (AsyncLocalStorage)
    participant Ext as Prisma Extension
    participant DB as PostgreSQL

    Page->>Guard: session = await auth()
    Guard-->>Page: session.user.clinicId
    alt clinicId missing
        Page->>Page: redirect('/unauthorized')
        Note over Page: Hard fail — never silently proceeds
    else clinicId present
        Page->>Store: tenantStorage.run(clinicId, () => query())
        Store->>Ext: prisma.patient.findMany(...)
        Ext->>Ext: inject { clinicId } into WHERE / data
        Ext->>DB: scoped query
        DB-->>Page: only this clinic's rows
    end
```

**The one deliberate escape hatch** — `withTenantBypass()` — runs the callback with a
reserved sentinel context that the extension recognizes and skips scoping for. It exists
for genuine cross-clinic admin operations and is never reachable from a `||` fallback on
a possibly-missing session field. A dedicated regression test
(`__tests__/lib/tenant-scoping.test.ts`) statically scans the entire app source on every
CI run and fails the build if that unsafe fallback pattern is ever reintroduced.

---

## 🗃️ Data Model

```mermaid
erDiagram
    Clinic ||--o{ User : employs
    Clinic ||--o{ Patient : registers
    Clinic ||--o{ Appointment : schedules
    Clinic ||--o{ AuditLog : logs

    User ||--o{ Patient : "assignedDoctor / assignedNurse"
    User ||--o{ MedicalRecord : authors
    User ||--o{ Prescription : prescribes
    User ||--o{ LabResult : orders
    User ||--o{ StaffAssignment : has

    Patient ||--o{ Vitals : has
    Patient ||--o{ MedicalRecord : has
    Patient ||--o{ Appointment : books
    Patient ||--o{ Prescription : receives
    Patient ||--o{ LabResult : undergoes
    Patient ||--o{ Attachment : has
    Patient ||--o{ Message : sends
    Patient ||--o{ VitalThreshold : has

    Clinic {
        uuid id PK
        string name
        string slug
    }
    User {
        uuid id PK
        Role role
        uuid clinicId FK
    }
    Patient {
        uuid id PK
        string mrn
        uuid clinicId FK
        uuid assignedDoctorId FK
        uuid assignedNurseId FK
    }
    MedicalRecord {
        uuid id PK
        bytes encryptedContent
        bytes iv
        bytes authTag
        string recordType
    }
    Appointment {
        uuid id PK
        AppointmentStatus status
        AppointmentType type
    }
```

---

## 👥 Roles & Permissions

| Role | Dashboard scope | Can do |
|---|---|---|
| `ADMIN` | Whole clinic | User CRUD, audit log review, clinic-wide dashboard counts, patient admission |
| `DOCTOR` | Own assigned patients | View/edit charts, prescribe, order labs, **run AI Clinical Decision Support**, export PDFs |
| `NURSE` | Own assigned patients | Record vitals, view charts, run AI CDS |
| `RECEPTIONIST` | All clinic patients | Registration, appointment booking, print patient ID cards |
| `LAB_TECH` | Lab queue | View/record lab results |
| `PATIENT` | Own record only | Read-only appointments and (limited) chart access |

Access control is enforced in **two independent layers**: the Server Component /
route-level `redirect()` guard on role *and* `clinicId`, and — for every tRPC
mutation — an ownership check (`assignedDoctorId !== userId` → `FORBIDDEN`) so a
doctor in the right clinic still can't touch a colleague's patient.

---

## 🔄 Request Lifecycle (tRPC call)

```mermaid
flowchart LR
    A["Client calls<br/>trpc.ai.analyzeClinicalNote"] --> B{Rate limit<br/>middleware}
    B -->|"exceeded"| B1["429 TOO_MANY_REQUESTS"]
    B -->|"ok"| C{Auth<br/>middleware}
    C -->|"no session"| C1["401 UNAUTHORIZED"]
    C -->|"session ok"| D{Clinic isolation<br/>middleware}
    D --> E{Role check<br/>DOCTOR / NURSE only}
    E -->|"wrong role"| E1["403 FORBIDDEN"]
    E -->|"ok"| F{Patient lookup<br/>+ clinic match<br/>+ assignment match}
    F -->|"mismatch"| F1["404 NOT_FOUND"]
    F -->|"ok"| G["Call Gemini CDS<br/>with PHI-scrubbed note"]
    G --> H["Encrypt result<br/>AES-256-GCM"]
    H --> I["Store as<br/>AI_SUMMARY record"]
    I --> J["Create notification<br/>(critical-finding flag if red_flags present)"]
    J --> K["Write AuditLog"]
    K --> L["Return { success, recordId }"]

    style B1 fill:#E84545,color:#fff
    style C1 fill:#E84545,color:#fff
    style E1 fill:#E84545,color:#fff
    style F1 fill:#E84545,color:#fff
```

---

## 📄 Background Jobs (PDF Export)

The PDF export worker is a **separate service** (`apps/worker`) — deliberately, so a slow
PDF render never blocks a web request. It runs with a raw, unwrapped `PrismaClient`
(no `AsyncLocalStorage` context exists outside a web request), so every query manually
scopes by the `clinicId` carried in the signed QStash payload instead.

```mermaid
sequenceDiagram
    participant UI as Doctor's browser
    participant TRPC as tRPC (records.ts)
    participant QS as Upstash QStash
    participant WK as apps/worker
    participant DB as PostgreSQL
    participant ST as Supabase Storage

    UI->>TRPC: "Export as PDF"
    TRPC->>QS: publish({ recordId, userId, clinicId })
    QS-->>TRPC: 202 accepted
    QS->>WK: signed webhook (verified via Receiver)
    WK->>WK: verify upstash-signature
    WK->>DB: findFirst({ id, clinicId })  ← manual tenant scope
    WK->>WK: decryptRecord(AES-256-GCM)
    WK->>WK: renderToStream(RecordPDF)
    WK->>ST: upload PDF + createSignedUrl (7-day expiry)
    WK->>DB: create Notification + AuditLog
```

---

## 🤖 AI Clinical Decision Support

```mermaid
flowchart TD
    A["Doctor pastes clinical note<br/>(AIAnalysisPanel, patient chart)"] --> B["PHI scrub<br/>(names, phones, emails, SSNs stripped)"]
    B --> C["Gemini 1.5 Flash<br/>system-prompted as CDS, never diagnostic"]
    C --> D{"Structured JSON:<br/>differentials, red_flags,<br/>suggested_labs"}
    D --> E["Encrypt + store as<br/>MedicalRecord (AI_SUMMARY)"]
    D --> F{"EMERGENT/URGENT<br/>differential or red flag?"}
    F -->|"yes"| G["🚨 AI_CRITICAL_FLAG notification"]
    F -->|"no"| H["Routine 'analysis ready' notification"]
```

The system prompt explicitly instructs Gemini to return only a differential for
physician review — never a diagnosis — and the endpoint is gated to `DOCTOR`/`NURSE`
roles, scoped to the caller's own assigned patients, tested against wrong-role,
wrong-assignment, and cross-clinic access in `__tests__/trpc/ai.test.ts`.

---

## 🛡️ Security Architecture

| Control | Implementation |
|---|---|
| **Encryption at rest** | AES-256-GCM on every `MedicalRecord.encryptedContent`; IV + AuthTag stored alongside ciphertext |
| **Session model** | NextAuth v5 JWT, 4-hour max age |
| **Brute-force protection** | Account lockout after 5 failed logins (15-minute window), Redis-backed |
| **Multi-tenant isolation** | Prisma Client Extension + `AsyncLocalStorage`, enforced centrally — see [above](#-multi-tenant-isolation-model) |
| **PHI scrubbing** | Regex-based scrubber strips names/phones/emails/SSNs/addresses before any external AI call |
| **Audit trail** | Every login, view, create, update, delete → `AuditLog`; falls back to a Redis dead-letter queue if the DB write fails, so an outage never silently drops audit events |
| **Rate limiting** | Edge middleware (Upstash Ratelimit) + tRPC-layer, tiered: 20 req/10s standard, 5 req/min for auth & AI routes |
| **Security headers** | CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy set in `next.config.ts` |
| **Regression coverage** | `tenant-scoping.test.ts` statically fails CI if the tenant-bypass fallback anti-pattern is ever reintroduced |

---

## 💻 Local Development

**Prerequisites:** Node.js ≥ 22 · a Supabase project · an Upstash Redis database · a Google AI Studio API key

```bash
# 1. Install all workspace dependencies
npm install

# 2. Copy env template and fill in your values
cp apps/web/.env.example apps/web/.env.local

# 3. Generate the Prisma client
npm run db:generate

# 4. Apply migrations
npm run db:migrate:dev

# 5. Seed demo data
npm run db:seed

# 6. Start the web app
npm run dev
```

App runs at `http://localhost:3000`.

### Demo credentials (after seed)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@clinic.local` | `Admin1234!` |
| Doctor | `doctor@clinic.local` | `Doctor1234!` |
| Nurse | `nurse@clinic.local` | `Nurse1234!` |
| Receptionist | `reception@clinic.local` | `Reception1234!` |
| Lab Tech | `lab@clinic.local` | `LabTech1234!` |

### Generating secrets

```bash
# AUTH_SECRET / ACCESS_TOKEN_SECRET
openssl rand -base64 32

# RECORD_ENCRYPTION_KEY (must decode to exactly 32 bytes)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

---

## ✅ Testing

```bash
npm run test            # run once
npm run test:watch      # watch mode
npm run test:coverage   # with coverage report
```

| File | Covers |
|---|---|
| `__tests__/lib/crypto.test.ts` | AES-256-GCM encrypt/decrypt round-trips |
| `__tests__/lib/rate-limit.test.ts` | Redis-backed rate limiter logic |
| `__tests__/lib/tenant-scoping.test.ts` | Static regression guard against the tenant-bypass anti-pattern |
| `__tests__/trpc/auth.test.ts` | Login flow, lockout behavior |
| `__tests__/trpc/rbac.test.ts` | Role middleware rejects unauthenticated / wrong-role callers |
| `__tests__/trpc/isolation.test.ts` | Cross-clinic query boundary (real DB, clinic A cannot read clinic B's records) |
| `__tests__/trpc/ai.test.ts` | AI router role gating, assignment gating, cross-clinic gating |

`isolation.test.ts` needs a real Postgres connection and skips gracefully if one isn't
available — CI provides one via a service container.

---

## 🔁 CI/CD

`.github/workflows/ci.yml` runs on every push and pull request against `main`:

```mermaid
flowchart LR
    A[Checkout] --> B[Install deps]
    B --> C[Generate Prisma client]
    C --> D[Typecheck web]
    D --> E[Typecheck worker]
    E --> F[Build Next.js]
    F --> G["prisma migrate deploy<br/>(against a real Postgres service container)"]
    G --> H["Run full test suite<br/>(unit + integration)"]
```

---

## 🚀 Deployment

### Vercel (recommended for `apps/web`)

```bash
vercel deploy
```

Set all env vars in the Vercel dashboard. Also set `AUTH_TRUST_HOST=true` and
`AUTH_URL=https://your-domain.com`.

### `apps/worker` (Railway / Fly / any long-running Node host)

The worker is a standalone Express service — it is **not** deployable to Vercel's
serverless functions (it needs a persistent QStash webhook listener). Deploy it
separately, pointed at the same database.

---

## ⚠️ Known Limitations — Honest Status

This section exists on purpose. A portfolio project claiming to be "production-ready"
with no caveats is a red flag; here's what's actually still open:

- **Build/typecheck have not been verified by a live `next build` run outside CI** —
  CI will verify it on push, but confirm the badge is green before relying on this
  in an interview.
- **Test coverage is real but narrow** — the 7 test files cover auth, RBAC, tenant
  isolation, AI gating, crypto, and rate limiting. Appointments, prescriptions, and
  attachments have no dedicated test files yet.
- **No load testing** — rate limits and connection-pool settings (`connection_limit=2`
  for Supabase's free-tier pooler) are tuned for a demo, not production traffic.
- **No architecture decision records (ADRs)** — this README documents *what* the
  system does; it doesn't yet capture *why* certain tradeoffs were made (e.g.
  AsyncLocalStorage over middleware-only scoping) for a future maintainer.

---

<div align="center">

Built by **Madhavan Shivakumar** · [Portfolio](https://madhavan-shivakumar-dev.vercel.app) · [GitHub](https://github.com/Madhavan-dev18)

</div>