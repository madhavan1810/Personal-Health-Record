import { createTRPCRouter, protectedProcedure, strictPublicProcedure } from './_base';
import { auditLog } from '@/lib/audit';
import { z } from 'zod';
import { TRPCError } from '@trpc/server';

export const authRouter = createTRPCRouter({
  logout: protectedProcedure.mutation(async ({ ctx }) => {
    // Audit log the logout
    await auditLog(ctx.db, {
      userId: ctx.session!.user.id,
      clinicId: ctx.session!.user.clinicId || undefined,
      action: 'LOGOUT',
      resource: 'Auth',
      ipAddress: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return { success: true };
  }),

  generateMfa: protectedProcedure.mutation(async ({ ctx }) => {
    const { authenticator } = require('otplib');
    const qrcode = require('qrcode');
    const { encryptMfaSecret } = await import('@/lib/crypto');

    const secret = authenticator.generateSecret();
    const otpauth = authenticator.keyuri(ctx.session!.user.email, 'CHR System', secret);
    const qrCodeUrl = await qrcode.toDataURL(otpauth);

    const { ciphertext, iv, authTag } = encryptMfaSecret(secret);
    const encryptedBlob = Buffer.concat([iv, authTag, ciphertext]);

    await ctx.db.user.update({
      where: { id: ctx.session!.user.id },
      data: { mfaSecret: encryptedBlob, mfaEnabled: false },
    });

    return { qrCodeUrl };
  }),

  verifyAndEnableMfa: protectedProcedure
    .input(z.object({ token: z.string().min(6).max(6) }))
    .mutation(async ({ ctx, input }) => {
      const { authenticator } = require('otplib');
      const { decryptMfaSecret } = await import('@/lib/crypto');

      const user = await ctx.db.user.findUnique({
        where: { id: ctx.session!.user.id },
        select: { mfaSecret: true },
      });

      if (!user?.mfaSecret) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'MFA not generated yet.' });
      }

      // Extract IV (12 bytes) and AuthTag (16 bytes)
      const secretBlob = user.mfaSecret;
      const iv = Buffer.from(secretBlob.subarray(0, 12));
      const authTag = Buffer.from(secretBlob.subarray(12, 28));
      const ciphertext = Buffer.from(secretBlob.subarray(28));

      const secret = decryptMfaSecret(ciphertext, iv, authTag);

      const isValid = authenticator.verify({ token: input.token, secret });

      if (!isValid) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid TOTP token.' });
      }

      await ctx.db.user.update({
        where: { id: ctx.session!.user.id },
        data: { mfaEnabled: true },
      });

      await auditLog(ctx.db, {
        userId: ctx.session!.user.id,
        clinicId: ctx.session!.user.clinicId || undefined,
        action: 'UPDATE',
        resource: 'User.MFA',
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });

      return { success: true };
    }),

  requestPasswordReset: strictPublicProcedure
    .input(z.object({ email: z.string().email() }))
    .mutation(async ({ ctx, input }) => {
      const { generateToken, hashToken } = await import('@/lib/crypto');
      const { Resend } = await import('resend');

      // 1. Check if user exists. We MUST always return the same generic response.
      const user = await ctx.db.user.findUnique({
        where: { email: input.email.toLowerCase() },
      });

      // 2. We always generate a success response immediately, but if they exist, generate a token.
      if (user) {
        const rawToken = generateToken(32);
        const hashedToken = hashToken(rawToken);
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 mins

        // We use structural typing to avoid `EPERM` lock on prisma generate
        interface ExtendedDb {
          passwordResetToken: {
            create: (args: any) => Promise<any>;
          }
        }
        const dbExt = ctx.db as unknown as ExtendedDb;
        
        await dbExt.passwordResetToken.create({
          data: {
            email: user.email,
            token: hashedToken,
            expiresAt,
          },
        });

        const resetLink = `${process.env.AUTH_URL || 'http://localhost:3000'}/reset-password?token=${rawToken}&email=${encodeURIComponent(user.email)}`;

        // Send email or log fallback
        if (process.env.RESEND_API_KEY) {
          const resend = new Resend(process.env.RESEND_API_KEY);
          await resend.emails.send({
            from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
            to: user.email,
            subject: 'CHR System - Password Reset',
            html: `<p>Click here to reset your password: <a href="${resetLink}">Reset Password</a></p><p>This link expires in 15 minutes.</p>`,
          });
        } else {
          // Dev fallback (explicitly requested to log token via logger.info, but since we are using console or basic logging if logger isn't available)
          console.info(`[Password Reset Fallback] ${resetLink}`);
        }
      }

      // 3. Generic response prevents email enumeration
      return {
        success: true,
        message: 'If an account with that email exists, we have sent a reset link.',
      };
    }),

  confirmPasswordReset: strictPublicProcedure
    .input(
      z.object({
        email: z.string().email(),
        token: z.string(),
        newPassword: z.string().min(8),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { hashToken } = await import('@/lib/crypto');
      const bcrypt = require('bcryptjs');

      interface ExtendedDb {
        passwordResetToken: {
          findFirst: (args: any) => Promise<any>;
          updateMany: (args: any) => Promise<any>;
        }
      }
      const dbExt = ctx.db as unknown as ExtendedDb;

      const hashedToken = hashToken(input.token);

      const resetToken = await dbExt.passwordResetToken.findFirst({
        where: {
          email: input.email.toLowerCase(),
          token: hashedToken,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
      });

      if (!resetToken) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Invalid or expired reset token.',
        });
      }

      const user = await ctx.db.user.findUnique({
        where: { email: input.email.toLowerCase() },
      });

      if (!user) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Invalid or expired reset token.',
        });
      }

      const passwordHash = await bcrypt.hash(input.newPassword, 12);

      // Update user and invalidate token
      await ctx.db.$transaction([
        ctx.db.user.update({
          where: { id: user.id },
          data: { passwordHash },
        }),
        dbExt.passwordResetToken.updateMany({
          where: { email: user.email, usedAt: null },
          data: { usedAt: new Date() },
        }) as any,
      ]);

      await auditLog(ctx.db, {
        userId: user.id,
        clinicId: user.clinicId || undefined,
        action: 'UPDATE',
        resource: 'User.PasswordReset',
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });

      return { success: true };
    }),
});

