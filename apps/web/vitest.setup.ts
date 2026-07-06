import { vi } from 'vitest';

process.env.DATABASE_URL = "postgres://mock:mock@mock:5432/mock";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "mock_anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "mock_service";
process.env.UPSTASH_REDIS_REST_URL = "https://mock.upstash.io";
process.env.UPSTASH_REDIS_REST_TOKEN = "mock_token";
process.env.AUTH_SECRET = "mock_auth_secret_must_be_long_enough_for_crypto";
process.env.ACCESS_TOKEN_SECRET = "mock_access_token_secret_must_be_at_least_32_chars";
process.env.RECORD_ENCRYPTION_KEY = "s2MfN4r4KnQVkNOQXKQ0PneYBixSqprhYrQaiiQMt9g=";
process.env.GEMINI_API_KEY = "mock_gemini";

// Mock @upstash/ratelimit globally to prevent fetch calls to Upstash in tests
vi.mock('@upstash/ratelimit', () => {
  return {
    Ratelimit: class MockRatelimit {
      static slidingWindow() {
        return 'mock-limiter';
      }
      async limit() {
        return { success: true, limit: 100, remaining: 99 };
      }
    }
  };
});

// Mock @/lib/redis globally so the blacklist check in authMiddleware
// does not make real network calls in unit tests.
// Default: get() returns null (user is not blacklisted).
// Override per-test: vi.mocked(redis.get).mockResolvedValueOnce('true')
vi.mock('@/lib/redis', () => ({
  redis: {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    del: vi.fn().mockResolvedValue(1),
    expire: vi.fn().mockResolvedValue(1),
    incr: vi.fn().mockResolvedValue(1),
    lpush: vi.fn().mockResolvedValue(1),
    lrange: vi.fn().mockResolvedValue([]),
    llen: vi.fn().mockResolvedValue(0),
  },
}));
