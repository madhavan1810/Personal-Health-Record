import { z } from 'zod';

const envSchema = z.object({
  // ── Database ──────────────────────────────────────────────────
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url('NEXT_PUBLIC_SUPABASE_URL must be a valid URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is required'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, 'SUPABASE_SERVICE_ROLE_KEY is required'),

  // ── Cache ─────────────────────────────────────────────────────
  UPSTASH_REDIS_REST_URL: z.string().url('UPSTASH_REDIS_REST_URL must be a valid URL'),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1, 'UPSTASH_REDIS_REST_TOKEN is required'),

  // ── Auth ──────────────────────────────────────────────────────
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET must be at least 32 characters'),
  AUTH_URL: z.string().url().optional(),
  AUTH_TRUST_HOST: z.string().optional(),

  // ── Secrets ───────────────────────────────────────────────────
  ACCESS_TOKEN_SECRET: z.string().min(32, 'ACCESS_TOKEN_SECRET must be at least 32 characters'),
  /**
   * Must be exactly 32 bytes when base64-decoded.
   * Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   */
  RECORD_ENCRYPTION_KEY: z
    .string()
    .min(44)
    .max(44)
    .refine(
      (v) => {
        try {
          return Buffer.from(v, 'base64').length === 32;
        } catch {
          return false;
        }
      },
      { message: 'RECORD_ENCRYPTION_KEY must be a base64-encoded 32-byte value (44 chars)' }
    ),

  // ── AI ────────────────────────────────────────────────────────
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
  GEMINI_MODEL: z.string().default('gemini-1.5-flash'),

  // ── Email ─────────────────────────────────────────────────────
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().email().optional(),

  // ── Background Jobs (QStash + Worker) ─────────────────────────
  /**
   * Upstash QStash token for publishing background jobs (PDF export).
   * Optional — if absent, enqueuePdfExport falls back to a direct local call.
   */
  UPSTASH_QSTASH_TOKEN: z.string().optional(),
  /**
   * Upstash QStash base publish URL.
   * Default: the standard QStash v2 endpoint.
   */
  UPSTASH_QSTASH_URL: z
    .string()
    .url()
    .default('https://qstash.upstash.io/v2/publish/'),
  /**
   * Full webhook URL of the background worker service.
   * Must be publicly reachable in production (not localhost).
   */
  WORKER_WEBHOOK_URL: z
    .string()
    .url()
    .default('http://localhost:3002/api/qstash/webhook'),

  // ── Observability ─────────────────────────────────────────────
  SENTRY_DSN: z.string().url().optional(),

  // ── Runtime ───────────────────────────────────────────────────
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

const skipValidation = process.env.SKIP_ENV_VALIDATION === 'true';

const parsed = skipValidation
  ? envSchema.safeParse({
      DATABASE_URL: 'postgres://mock:mock@localhost:5432/mock',
      NEXT_PUBLIC_SUPABASE_URL: 'https://mock.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'mock_anon',
      SUPABASE_SERVICE_ROLE_KEY: 'mock_service',
      UPSTASH_REDIS_REST_URL: 'https://mock.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'mock_token',
      AUTH_SECRET: 'mock_auth_secret_must_be_at_least_32_chars_long',
      ACCESS_TOKEN_SECRET: 'mock_access_token_secret_must_be_at_least_32_chars_long',
      RECORD_ENCRYPTION_KEY: 's2MfN4r4KnQVkNOQXKQ0PneYBixSqprhYrQaiiQMt9g=',
      GEMINI_API_KEY: 'mock_gemini',
      NODE_ENV: 'production',
    })
  : envSchema.safeParse(process.env);

if (!parsed.success) {
  const formatted = parsed.error.format();
  console.error('❌ Invalid environment variables:');
  console.error(JSON.stringify(formatted, null, 2));
  throw new Error(
    `Invalid environment variables:\n${parsed.error.issues
      .map((i) => `  • ${i.path.join('.')}: ${i.message}`)
      .join('\n')}`
  );
}

export const env = parsed.data;
