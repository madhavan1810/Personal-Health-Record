# LLM Council Transcript: Prisma Transaction P2028 Error

**Date:** 2026-07-02
**Context:** Prisma `P2028: Transaction API error: Unable to start a transaction in the given time.` occurs in `patient.ts`. The project uses Supabase PostgreSQL free tier with `connection_limit=2` and `pgbouncer=true`.

## The Question

"I'm encountering a `PrismaClientKnownRequestError: Transaction API error: Unable to start a transaction in the given time (P2028)` in my Next.js 15 app. The error points to the `create` procedure in `apps/web/server/trpc/patient.ts`. How should I fix this?"

## Advisor Responses

**The Contrarian**
"You're blaming Prisma and Supabase, but look at your code. You wrapped a single `.create()` call inside an interactive `$transaction()`. Why? Transactions are for atomic multi-statement operations. By using an interactive transaction for a single query, you're needlessly reserving a dedicated connection from your tiny pool of 2 connections, adding round-trip latency, and inviting P2028 timeouts under any concurrent load. Strip out the transaction entirely. Just use `ctx.db.patient.create()`. You're solving a self-inflicted wound."

**The First Principles Thinker**
"Let's trace the connection pool. You have a `connection_limit` of 2. Next.js App Router (especially in development mode with HMR or multiple concurrent API calls) spawns multiple requests. An interactive `$transaction` requires a persistent connection for its duration. If two requests come in simultaneously, both claim a connection for their transactions. If a third request arrives, it hangs and times out (P2028). The root cause is the mismatch between serverless concurrency and a connection pool of 2. You need to either increase the connection pool or fundamentally eliminate interactive transactions when using PgBouncer in a highly constrained environment."

**The Expansionist**
"The real issue here is that we are hitting the limits of direct PostgreSQL connections in a modern Next.js 15 Edge/Serverless architecture. We shouldn't be worrying about connection limits of 2. We should migrate to Prisma Accelerate or Supabase's HTTP data API, or at the very least use the Prisma Edge driver. If we switch to standard HTTP fetching instead of raw TCP connections via PgBouncer, we completely eliminate transaction timeouts and can scale to infinite patients without connection pooling bottlenecks."

**The Outsider**
"I see a file called `prisma.ts` where you manually manipulate the `DATABASE_URL` string to append `pgbouncer=true` and `connection_limit=2`. This is a giant red flag. You're overriding the environment variable in code, which is confusing and brittle. If you want connection limits, put them in the `.env` file! Also, you're using an interactive transaction for one query. That just looks like bad copy-pasting from a tutorial."

**The Executor**
"Remove the `$transaction` wrapper around the single `patient.create` call in `patient.ts`. It's completely unnecessary for a single database operation and is holding up your tiny connection pool. Change it to: `const patient = await ctx.db.patient.create({ ... })`. It takes 10 seconds to fix, instantly stops the timeouts, and requires zero infrastructure changes."

## Peer Reviews

**Reviewer 1**
- Strongest: Executor & Contrarian. They both hit the nail on the head. Using a transaction for a single insert is pointless.
- Blind spot: Expansionist is suggesting a massive architectural rewrite for a simple bug.
- Missed by all: The audit log in `patient.ts` is a separate query. If it fails, the patient is still created. If they *wanted* atomicity, they should have put the `auditLog` inside the transaction! But `auditLog` takes `ctx.db`, not `tx`.

**Reviewer 2**
- Strongest: Contrarian. Points out the absurdity of the single-query transaction.
- Blind spot: Outsider focuses too much on the URL manipulation (which was probably done intentionally to enforce free-tier limits as per the project constraints).
- Missed by all: The `auditLog` utility function is currently not part of the transaction.

**Reviewer 3**
- Strongest: First Principles. Explains exactly *why* `connection_limit=2` plus interactive transactions equals P2028.
- Blind spot: Contrarian assumes it was pointless, but maybe the developer intended to add more operations to the transaction later.
- Missed by all: We can use nested writes or batch transactions (`$transaction([query1, query2])`) which are much safer with PgBouncer than interactive transactions (`$transaction(async (tx) => ...)`).

**Reviewer 4**
- Strongest: Executor. Provides the immediate actionable fix.
- Blind spot: First principles identifies the concurrency issue but doesn't offer a code-level fix for this specific procedure.
- Missed by all: Supabase's PgBouncer (transaction mode) fundamentally breaks Prisma interactive transactions unless you have a dedicated session pool.

**Reviewer 5**
- Strongest: Contrarian.
- Blind spot: None of the advisors noted that in Next.js development, HMR creates multiple Prisma client instances if not careful, exhausting the pool even faster. (Though `global.__prisma` is used in `prisma.ts`, so that's mitigated).
- Missed by all: The audit log is completely detached from the patient creation.

## Chairman Synthesis

**Where the Council Agrees**
The P2028 timeout is caused by exhausting the strictly limited connection pool (`connection_limit=2`). The immediate trigger is the use of an interactive `$transaction` in `patient.ts` for a single `.create()` operation, which needlessly locks a dedicated connection.

**Where the Council Clashes**
The Expansionist wants to move to Prisma Accelerate or HTTP connections, while the Executor and Contrarian want to just remove the transaction wrapper. Given the project's zero recurring cost constraints, paid solutions like Accelerate are invalid. The code-level fix is the clear winner.

**Blind Spots the Council Caught**
- An interactive transaction was used for a single `patient.create` call, which provides zero benefit over a direct `ctx.db.patient.create`. Single row inserts are implicitly atomic in PostgreSQL.
- The `auditLog` call happens *after* the transaction. If the original intent was to ensure both the patient and the audit log were created atomically, it failed anyway because `auditLog` uses `ctx.db` instead of the transaction client `tx`.
- Supabase's PgBouncer in transaction mode (`pgbouncer=true`) does not play well with Prisma interactive transactions because they hold the connection across multiple tick boundaries.

**The Recommendation**
Remove the interactive `$transaction` wrapper around the patient creation. Since you have a highly constrained connection pool (2 connections), you should avoid Prisma interactive transactions (`$transaction(async (tx) => ...)`) entirely in this architecture. If you ever need atomic multi-table writes, use nested writes or Prisma batch transactions (`$transaction([query1, query2])`), which are safe for PgBouncer.

**The One Thing to Do First**
Refactor the `create` procedure in `apps/web/server/trpc/patient.ts` to use a direct `ctx.db.patient.create()` call.
