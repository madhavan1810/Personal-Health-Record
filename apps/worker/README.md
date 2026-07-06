# @chr/worker

This is the asynchronous background job processing worker for the CHR-System.

## Architecture

The worker uses an Express HTTP server to receive webhook invocations from **Upstash QStash**. It runs independently of the main Next.js web application (`apps/web`). This architectural choice (documented in `0003-background-jobs-qstash-worker.md`) ensures that long-running operations—like generating PDFs or batching emails—do not block the main tRPC thread or exceed serverless function timeouts.

## Security & Trust Boundaries

- **Authentication**: The worker validates the incoming QStash payload signature (`upstash-signature`) using the `@upstash/qstash` SDK. Requests with missing or invalid signatures are rejected with a `401 Unauthorized`.
- **Tenant Isolation**: Unlike the main web application which relies on NextAuth and `AsyncLocalStorage` to automatically scope Prisma queries by `clinicId`, the background worker runs statelessly. **It explicitly bypasses the standard Prisma wrapper** and uses a raw `PrismaClient`. All queries are manually scoped using the `clinicId` provided in the securely signed QStash payload.
- **Data Protection**: Since this worker interacts with encrypted PHI (e.g. medical records), it directly imports and utilizes `@chr/crypto` to decrypt the records into memory just-in-time before rendering PDFs.

## Failure & Retry Strategy

Because Upstash QStash handles the queuing, any failure in the worker (e.g. a `500 Internal Server Error` thrown due to database unavailability or a missing record) is automatically caught by QStash. QStash will retry the delivery based on its configured backoff strategy and eventually route the message to a Dead Letter Queue (DLQ) if it continually fails, ensuring no jobs are silently dropped.
