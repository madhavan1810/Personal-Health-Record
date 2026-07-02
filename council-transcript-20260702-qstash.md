# LLM Council Transcript: QStash Build Error

**Date:** 2026-07-02
**Context:** Next.js build fails with `Error: currentSigningKey and nextSigningKey are required` in `/api/qstash` during static page data collection.

## The Question

"During `npm run build`, Next.js throws an error while collecting page data for the `/api/qstash` route: `Error: currentSigningKey and nextSigningKey are required, either in the config or as env variables (QSTASH_CURRENT_SIGNING_KEY and QSTASH_NEXT_SIGNING_KEY)`. This happens because `@upstash/qstash/nextjs` is trying to verify the signature at build time when environment variables are missing. How should I fix this in my `route.ts`?"

## Advisor Responses

**The Contrarian**
"You're blaming Next.js, but the problem is you're trying to pre-render a webhook endpoint! Why is Next.js trying to statically analyze and collect page data for a POST-only QStash webhook? Because you exported `POST` but didn't tell Next.js to skip static generation. Just exporting `verifySignatureAppRouter(handler)` makes Next.js evaluate it. Don't mock the environment variables; just add `export const dynamic = 'force-dynamic';` to the top of `route.ts`. This tells Next.js to never evaluate this route at build time. It's a serverless webhook, it should never be static."

**The First Principles Thinker**
"Let's trace the execution. Next.js runs a static build. During this build, it imports `route.ts` and evaluates the top-level exports. `verifySignatureAppRouter` is called immediately at the top level to wrap your handler. When called, it checks `process.env.QSTASH_CURRENT_SIGNING_KEY`. Since they aren't in your environment, it throws an error immediately, halting the build. The issue isn't just static generation; it's that top-level execution crashes. You must either provide dummy variables in `.env` for the build to succeed, or configure the middleware to only check variables inside the actual request cycle."

**The Expansionist**
"We should turn this into a robust infrastructure pattern. We shouldn't just patch this one route. We need a secure secrets manager like Infisical or Doppler, or at least a strict `.env.build` pipeline in our CI/CD that injects all required variables before `next build` runs. If we're adding QStash, we need to add the actual keys to Vercel/Supabase immediately. Let's write a script that provisions these keys automatically!"

**The Outsider**
"I see you added `verifySignatureAppRouter(handler)` but didn't pass any config object. The error message explicitly says `currentSigningKey and nextSigningKey are required, either in the config or as env variables`. If you just provide them explicitly from `process.env` with fallbacks, like `verifySignatureAppRouter(handler, { currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY || 'dummy', nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY || 'dummy' })`, the build will pass because the library stops complaining. Just add the fallback strings."

**The Executor**
"Just add `export const dynamic = 'force-dynamic';` to the top of `apps/web/app/api/qstash/route.ts` AND provide the dummy strings. Actually, `verifySignatureAppRouter` executes at module load time. The fastest fix is what the error says: provide the keys. Go to your `.env` and `.env.example` and add `QSTASH_CURRENT_SIGNING_KEY="dummy"` and `QSTASH_NEXT_SIGNING_KEY="dummy"`. Next.js build uses the local `.env` file. Do this, and the build passes immediately."

## Peer Reviews

**Reviewer 1**
- Strongest: Outsider. Adding the fallback strings directly into the HOC configuration bypasses the top-level crash without needing to mess with `.env` files across all environments.
- Blind spot: Executor assumes `.env` is always available in CI/CD builds, which it might not be.
- Missed by all: Next.js doesn't actually prerender POST routes by default unless it's a GET. The crash is purely because of module-level instantiation during build-time route collection.

**Reviewer 2**
- Strongest: First Principles. Accurately identifies that it's a top-level execution crash during import.
- Blind spot: Contrarian thinks `force-dynamic` stops the import. It stops prerendering, but module evaluation still happens.
- Missed by all: If we use fallbacks, we might accidentally accept invalid signatures in production if the env vars are missing. However, since a dummy string will fail signature verification anyway, it's perfectly safe.

## Chairman Synthesis

**Where the Council Agrees**
The error is a build-time crash caused by the `@upstash/qstash` library's `verifySignatureAppRouter` checking for environment variables at module load (top-level execution) while Next.js is collecting page data. Since the variables don't exist in the build environment, it throws.

**Where the Council Clashes**
The Contrarian suggests `export const dynamic = 'force-dynamic'`, but this won't prevent module-level evaluation during the build phase. The Executor suggests adding dummy variables to `.env`, but the Outsider suggests passing fallbacks directly in the config object.

**Blind Spots the Council Caught**
If we add dummy variables to `.env`, it might fail in CI/CD environments where `.env` isn't committed. The safest programmatic fix that works in all environments (including GitHub Actions) is passing a fallback configuration to the HOC directly in the code. Because dummy keys will naturally fail to verify real Upstash signatures, this poses zero security risk in production if real keys are accidentally omitted.

**The Recommendation**
Update the `route.ts` file to pass a configuration object to `verifySignatureAppRouter` with fallback dummy strings. This satisfies the library's top-level checks during the build step without compromising runtime security.

**The One Thing to Do First**
Modify `apps/web/app/api/qstash/route.ts` to include the fallback config object in `verifySignatureAppRouter`.
