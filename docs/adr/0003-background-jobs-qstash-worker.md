# ADR 0003: Background Job Processing via Upstash QStash and Standalone Worker

## Status
Accepted

## Context
Generating PDFs (clinical summaries, records) is a resource-intensive operation that blocks the Next.js serverless functions if executed inline. Serverless platforms like Vercel enforce strict execution limits (e.g. 10–60 seconds).
We need a robust background execution pattern that keeps the user interface responsive and offloads processing work.

## Decision
We decouple PDF generation from the primary Next.js web application:
1. **Upstash QStash**: The web application enqueues tasks by publishing JSON payloads to Upstash QStash.
2. **Standalone Webhook Worker**: A separate long-running server (`apps/worker`) acts as the QStash webhook receiver. It processes the payload, fetches necessary medical records using secure, authenticated channels, generates the PDF, and uploads it to private Supabase storage.
3. **Local Dev Fallback**: If `UPSTASH_QSTASH_TOKEN` is not configured, the web application falls back to a direct, fire-and-forget HTTP request directly to the local worker port to simplify developer onboarding.

## Consequences
- **Pros**: Next.js serverless functions remain thin and quick.
- **Pros**: Upstash QStash handles retries, rate-limits, and schedules automatically.
- **Cons**: Requires a separate running process (`apps/worker`) in the deployment stack.
