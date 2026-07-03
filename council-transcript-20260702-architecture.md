# LLM Council Transcript: Architecture Review of Staff Assignment & Dashboard

**Date:** 2026-07-02
**Context:** Pressure-testing the proposed architectural plan (1:1 `CommonHealthInfo` table and implicit M:N Prisma self-relations) before execution.

## The Question

"I have proposed an architectural plan for a Staff Assignment and Common Health Info Dashboard system in CHR-System. The plan includes: 1) adding an implicit many-to-many self-relation on the `User` model to link doctors and nurses, 2) extracting `bloodType` and `allergies` from the `Patient` model into a new 1:1 `CommonHealthInfo` table that also stores `chronicConditions`, `familyHistory`, and `baselineRisk`, 3) creating `adminRouter` procedures for assigning staff with strict `clinicId` boundaries, 4) creating a neumorphic React component for the dashboard. I need to know if this architecture is robust, or if there are better approaches to modeling the data and enforcing RBAC/multi-tenancy in Prisma and Next.js."

## Advisor Responses

**The Contrarian**
"Extracting `bloodType` and `allergies` into a separate 1:1 `CommonHealthInfo` table is an over-engineered mistake. Why create a 1:1 join for data that is queried every single time a patient profile is loaded? It adds a JOIN to your hottest queries for zero benefit and requires a data migration script. You are using PostgreSQL; just add `chronicConditions`, `familyHistory`, and `baselineRisk` directly to the `Patient` model. Also, an implicit many-to-many self-relation for Doctor-Nurse in Prisma is notoriously hard to query efficiently if you want to store metadata later. Use an explicit junction table."

**The First Principles Thinker**
"What is the actual problem we're solving? We need to link staff (RBAC) and display core health data. The core of any EHR is the Patient record. Splitting core demographic/baseline data across multiple tables violates the principle of locality. For staff assignment, an implicit m:n relation works mathematically, but in reality, assignments are often temporal or scoped. If you use an explicit assignment model, you can enforce the `clinicId` boundary natively."

**The Expansionist**
"The `CommonHealthInfo` table is a great idea, but it should be versioned! Baseline health info changes (new allergies, updated risk models). Instead of a 1:1 table that just overwrites data, make it a 1:N append-only log, and the dashboard always reads the latest entry. This gives you a chronological history of their health baseline, which is massive for AI-driven predictive insights later on."

**The Outsider**
"I'm looking at your plan. You say you want zero recurring costs and are using Supabase. If you do an implicit many-to-many self-relation in Prisma, it generates a hidden table named `_DoctorNurse`. You won't be able to easily query this hidden table from Supabase Studio or write direct SQL against it if you ever need to debug. Always use explicit junction tables in Prisma when building on Supabase so your database schema remains readable outside of the ORM."

**The Executor**
"Just add the new fields to the `Patient` model. Stop making new tables. It takes 3 lines of Prisma code to add `chronicConditions`, `familyHistory`, and `baselineRisk` to the existing `Patient` model. For the doctor-nurse link, an explicit model `NurseAssignment { doctorId, nurseId, clinicId }` is better because it allows you to enforce the `clinicId` boundary at the database level with a compound unique constraint. Do the simplest thing that ships today."

## Peer Reviews

**Reviewer 1**
- Strongest: Contrarian. Moving existing data to a 1:1 table is a classic over-engineering trap.
- Blind spot: Expansionist. Suggesting append-only logs for basic health info is way out of scope for the current requirements.
- Missed by all: The `CommonHealthInfo` update needs strict RBAC. If it's part of the `Patient` table, updating it might accidentally overwrite other demographic fields unless the tRPC endpoint uses strict `select` / `data` omit types.

**Reviewer 2**
- Strongest: Executor. Adding fields directly to `Patient` avoids data migration overhead. The explicit junction table idea with `clinicId` is brilliant for multi-tenancy.
- Blind spot: First Principles. Getting bogged down in temporal logic when the requirement just says "assign nurse to doctor".

**Reviewer 3**
- Strongest: Outsider. Hidden Prisma tables (`_TableName`) are a nightmare to manage in Supabase Studio.
- Missed by all: If we use the `Patient` model, the `baselineRisk` should probably be an Enum rather than a String to ensure data integrity on the UI gauge chart.

## Chairman Synthesis

**Where the Council Agrees**
Extracting `bloodType` and `allergies` into a separate 1:1 `CommonHealthInfo` table is a mistake. It adds unnecessary JOINs, complicates data migration, and provides no real benefit. Furthermore, implicit many-to-many self-relations in Prisma are heavily discouraged here because they create hidden tables that are difficult to query directly in Supabase Studio.

**Where the Council Clashes**
The Expansionist wants versioned, append-only health records, while the Executor and Contrarian want the simplest possible extension of the `Patient` table. Given the constraints of "zero recurring cost" and "keep it simple," avoiding database bloat wins.

**Blind Spots the Council Caught**
1. **Multi-tenancy in Junction Tables:** The Executor noted that using an explicit junction table (`StaffAssignment`) allows you to enforce `clinicId` matching at the database level using compound keys, which is critical for strict multi-tenancy.
2. **Supabase Visibility:** The Outsider correctly pointed out that Prisma's hidden tables are very hard to work with in the Supabase UI.
3. **Data Integrity:** If we keep the fields on `Patient`, we need to ensure the tRPC endpoint strictly validates inputs so an update to the health info doesn't overwrite the patient's name or contact info. `baselineRisk` should be a Prisma Enum.

**The Recommendation**
Do not create a 1:1 `CommonHealthInfo` table. Instead, add `chronicConditions` (String[]), `familyHistory` (String?), and `baselineRisk` (Enum) directly to the `Patient` model. For staff assignments, create an explicit `StaffAssignment` model with `doctorId`, `nurseId`, and `clinicId` to guarantee strict multi-tenant boundaries.

**The One Thing to Do First**
Discard the current `schema.prisma` plan and rewrite it using an explicit `StaffAssignment` junction table and direct column additions to the `Patient` model.
