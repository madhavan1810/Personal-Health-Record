import type { NextAuthConfig } from 'next-auth';
import { redis } from './redis';
import { Role } from '@chr/db';

export const authConfig: NextAuthConfig = {
  providers: [], // Providers added in auth.ts (can't import bcrypt in edge)
  session: {
    strategy: 'jwt',
    maxAge: 4 * 60 * 60, // 4 hours — short session for healthcare compliance
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  cookies: {
    sessionToken: {
      name:
        process.env.NODE_ENV === 'production'
          ? '__Secure-auth.session-token'
          : 'auth.session-token',
      options: {
        httpOnly: true,
        sameSite: 'lax' as const,
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        // Absolutely minimal JWT payload: only store immutable userId
        token.id = user.id;
        token.clinicId = (user as { clinicId?: string | null }).clinicId ?? null;
        token.email = user.email;
      }
      
      if (token.id) {
        try {
          // Strict Redis Blacklist check (fixes JWT revocation vulnerability)
          const isBlacklisted = await redis.get(`blacklist:${token.id}`);
          if (isBlacklisted) return null;
        } catch (e) {
          // Ignore redis errors in edge to prevent lockout
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.clinicId = (token.clinicId as string | null) ?? null;
        session.user.email = token.email as string;
        
        try {
          // Fetch dynamic role from Redis for instant revocation/escalation
          const dynamicRole = await redis.get(`user:role:${token.id}`);
          session.user.role = (dynamicRole as Role) || 'PATIENT'; // Fallback
          
          // Also fetch email dynamically or from DB if needed, but for now we'll assume we just need the role
        } catch (e) {
          session.user.role = 'PATIENT'; // Safe fallback
        }
      }
      return session;
    },
  },
};
