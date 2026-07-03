'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { trpc } from '@/lib/trpc/client';
import { toast } from 'sonner';
import { QrCode, KeyRound, Loader2, ArrowRight } from 'lucide-react';
import Image from 'next/image';

export function MfaSetupClient() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [qrCodeData, setQrCodeData] = useState<string | null>(null);
  const [token, setToken] = useState('');
  
  const generateMfa = trpc.auth.generateMfa.useMutation({
    onSuccess: (data) => {
      setQrCodeData(data.qrCodeUrl);
      setStep(2);
    },
    onError: () => toast.error('Failed to generate MFA secret'),
  });

  const verifyMfa = trpc.auth.verifyAndEnableMfa.useMutation({
    onSuccess: () => {
      toast.success('MFA enabled successfully! Please log in again to apply changes.', { duration: 5000 });
      setTimeout(() => {
        router.push('/login');
      }, 2000);
    },
    onError: (err) => toast.error(err.message || 'Invalid TOTP code'),
  });

  if (step === 1) {
    return (
      <div className="space-y-6">
        <div className="text-center space-y-2">
          <QrCode className="w-12 h-12 text-accent mx-auto" />
          <h2 className="text-xl font-bold text-foreground">Step 1: Generate Key</h2>
          <p className="text-sm text-muted">Click below to generate your unique TOTP secret. You will need an authenticator app (like Google Authenticator or Authy).</p>
        </div>
        <button 
          onClick={() => generateMfa.mutate()} 
          disabled={generateMfa.isPending}
          className="btn btn-neu w-full flex items-center justify-center gap-2"
        >
          {generateMfa.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
          Generate QR Code
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <h2 className="text-xl font-bold text-foreground">Step 2: Scan & Verify</h2>
        <p className="text-sm text-muted">Scan this QR code with your authenticator app, then enter the 6-digit code below to verify.</p>
      </div>

      {qrCodeData && (
        <div className="flex justify-center p-4 bg-white rounded-xl shadow-inset-neu w-max mx-auto">
          <Image src={qrCodeData} alt="MFA QR Code" width={200} height={200} />
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label className="label">6-Digit Code</label>
          <input
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="input-neu w-full text-center text-2xl tracking-widest font-mono py-4"
          />
        </div>
        
        <button 
          onClick={() => verifyMfa.mutate({ token })} 
          disabled={token.length !== 6 || verifyMfa.isPending}
          className="btn btn-neu w-full flex items-center justify-center gap-2"
        >
          {verifyMfa.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Verify & Enable'}
          {!verifyMfa.isPending && <ArrowRight className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
