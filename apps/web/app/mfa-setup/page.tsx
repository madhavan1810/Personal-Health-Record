import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ShieldCheck } from 'lucide-react';
import { MfaSetupClient } from './MfaSetupClient';

export const metadata = { title: 'Setup Multi-Factor Authentication' };

export default async function MfaSetupPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { mfaEnabled: true }
  });

  if (dbUser?.mfaEnabled) {
    redirect(`/${session.user.role.toLowerCase()}`);
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-accent mx-auto flex items-center justify-center shadow-accent mb-6">
            <ShieldCheck className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-black text-foreground tracking-tight">Secure Your Account</h1>
          <p className="text-muted mt-2">
            Multi-Factor Authentication (MFA) is strictly required for all CHR System staff to protect patient data.
          </p>
        </div>

        <div className="card shadow-neu border-border/50">
          <MfaSetupClient />
        </div>
      </div>
    </div>
  );
}
