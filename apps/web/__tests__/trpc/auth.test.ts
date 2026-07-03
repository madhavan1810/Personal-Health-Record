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
  passwordResetToken: {
    create: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
  },
  $transaction: vi.fn((cb) => cb(mockDb)),
};

// Create a caller with an unauthenticated context
const createCaller = (session: any = null, ip = '127.0.0.1') => {
  return appRouter.createCaller({
    session,
    db: mockDb as any,
    req: {} as any,
    res: {} as any,
    ip,
    userAgent: 'test-agent',
    requestId: 'req-123',
  });
};

describe('Auth Router', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('requestPasswordReset', () => {
    it('returns generic success even if email does not exist (anti-enumeration)', async () => {
      mockDb.user.findUnique.mockResolvedValueOnce(null);
      const caller = createCaller();
      
      const result = await caller.auth.requestPasswordReset({ email: 'nonexistent@example.com' });
      expect(result).toEqual({ success: true, message: 'If an account with that email exists, we have sent a reset link.' });
      
      // Should not create a token
      expect(mockDb.passwordResetToken.create).not.toHaveBeenCalled();
    });
  });

  describe('confirmPasswordReset', () => {
    it('throws error for invalid token', async () => {
      mockDb.passwordResetToken.findFirst.mockResolvedValueOnce(null);
      const caller = createCaller();

      await expect(
        caller.auth.confirmPasswordReset({ email: 'test@example.com', token: 'invalid_token', newPassword: 'password123' })
      ).rejects.toThrow('Invalid or expired reset token.');
    });
  });
});
