import { describe, it, expect, vi, beforeEach } from 'vitest';
import { appRouter } from '@/server/trpc/router';

const mockDb = {
  user: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
  $transaction: vi.fn((cb) => cb(mockDb)),
};

// Create a caller with an unauthenticated context
const createCaller = (session: any = null, ip = '127.0.0.1') => {
  return appRouter.createCaller({
    session,
    db: mockDb as any,
    ip,
    userAgent: 'test-agent',
    requestId: 'req-123',
  });
};

describe('Auth Router', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

});
