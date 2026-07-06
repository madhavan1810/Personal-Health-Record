import { PrismaClient } from '@chr/db';
import { AsyncLocalStorage } from 'async_hooks';
import { env } from './env';
import { getLogger } from './logger';

const log = getLogger('prisma');

declare global {
  // eslint-disable-next-line no-var
  var __prisma: ReturnType<typeof buildPrismaClient> | undefined;
  // eslint-disable-next-line no-var
  var __tenantStorage: AsyncLocalStorage<string> | undefined;
}

/** Carries the current clinic_id for automatic multi-tenant row scoping. */
export const tenantStorage = globalThis.__tenantStorage ?? new AsyncLocalStorage<string>();

if (env.NODE_ENV !== 'production') {
  globalThis.__tenantStorage = tenantStorage;
}

export const withTenantBypass = async <T>(fn: () => Promise<T>) => {
  return tenantStorage.run('BYPASS_TENANT_ISOLATION', async () => {
    return await fn();
  });
};

/**
 * Models that are always scoped to a clinic.
 * ADMIN-level queries that need cross-clinic access must bypass
 * the tenantStorage context (i.e. be called outside a tenanted procedure).
 */
const TENANT_MODELS = new Set([
  'Patient',
  'MedicalRecord',
  'Vitals',
  'Appointment',
  'Prescription',
  'LabResult',
  'User',
  'Notification',
  'AuditLog',
]);

const WRITE_OPS = new Set(['create', 'createMany', 'update', 'updateMany', 'upsert']);
const FILTER_OPS = new Set(['findMany', 'findFirst', 'count', 'deleteMany', 'updateMany']);

function buildPrismaClient() {
  // Ensure safe connection pooling limits for free-tier constraints
  let dbUrl = env.DATABASE_URL;
  
  try {
    const url = new URL(dbUrl);
    // Force PgBouncer mode for Supabase pooled connections
    if (!url.searchParams.has('pgbouncer')) {
      url.searchParams.set('pgbouncer', 'true');
    }
    // Force strict limits to prevent P2024 exhaustion across Next.js workers
    url.searchParams.set('connection_limit', '2');
    url.searchParams.set('pool_timeout', '30');
    dbUrl = url.toString();
  } catch (e) {
    // Fallback if URL parsing fails
    log.warn('Could not parse DATABASE_URL, proceeding with raw URL.');
  }

  const client = new PrismaClient({
    log:
      env.NODE_ENV === 'development'
        ? [
            { emit: 'event', level: 'query' },
            { emit: 'event', level: 'error' },
            { emit: 'event', level: 'warn' },
          ]
        : [{ emit: 'event', level: 'error' }],
    datasources: { db: { url: dbUrl } },
  });

  // Dev: log slow queries > 500ms
  if (env.NODE_ENV === 'development') {
    // Prisma event types
    client.$on('query', (e: { duration: number; query: string }) => {
      if (e.duration > 500) {
        log.warn({ duration: e.duration, query: e.query }, 'Slow query detected');
      }
    });
  }

  // Global multi-tenant isolation extension
  return client.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }: any) {
          if (model && TENANT_MODELS.has(model)) {
            const clinicId = tenantStorage.getStore();

            if (clinicId === 'BYPASS_TENANT_ISOLATION') {
              return query(args);
            }

            if (!clinicId) {
              throw new Error(`TenantContextMissingError: Cannot query tenant model ${model} without a clinicId context.`);
            }

            const a = args as Record<string, unknown>;

            // Inject clinicId into WHERE clause for read/delete operations
            if (FILTER_OPS.has(operation)) {
              a.where = { ...(a.where as object), clinicId };
            } else if (a.where && typeof a.where === 'object') {
              a.where = { ...(a.where as object), clinicId };
            }

            // Inject clinicId into data for writes
            if (WRITE_OPS.has(operation) && a.data) {
              if (Array.isArray(a.data)) {
                a.data = (a.data as object[]).map((d) => ({ ...d, clinicId }));
              } else {
                a.data = { ...(a.data as object), clinicId };
              }
            }
          }

          return query(args);
        },
      },
    },
  });
}

export type ExtendedPrismaClient = ReturnType<typeof buildPrismaClient>;

export const prisma: ExtendedPrismaClient =
  globalThis.__prisma ?? buildPrismaClient();

if (env.NODE_ENV !== 'production') {
  globalThis.__prisma = prisma;
}
