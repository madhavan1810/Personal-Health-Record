# ADR 0002: Dual-Path Audit Logging with Redis Dead Letter Queue Fallback

## Status
Accepted

## Context
Under HIPAA and other healthcare security regulations, audit logs must be immutable and highly available. A system failure should not lose audit records. However, blocking medical procedures because the audit database is down creates a clinical safety hazard. 
We must balance clinical availability against absolute audit log completeness.

## Decision
We implement a dual-path audit logging mechanism:
1. **Primary Path (Database)**: Write the audit log directly to the PostgreSQL `audit_logs` table.
2. **Fallback Path (Redis DLQ)**: If the database write fails (due to connection timeout, EPERM, or rate limits), catch the error, log it as an emergency via the structured logger, and push the audit log payload to a Redis list (`audit:dlq`).
3. **Background Sync**: A worker or cron job regularly drains the Redis `audit:dlq` list and replays the records into the database once PostgreSQL service is fully operational.
4. **Non-Blocking Execution**: If both paths fail, we log an emergency and allow the clinical request to proceed rather than crashing the system, prioritising patient care.

## Consequences
- **Pros**: Clinical operations are never disrupted by audit infrastructure downtime.
- **Pros**: Redis serves as a fast, low-latency buffer for failed database records.
- **Cons**: Temporary consistency gap between the time an action is taken and when the audit record lands in the database.
