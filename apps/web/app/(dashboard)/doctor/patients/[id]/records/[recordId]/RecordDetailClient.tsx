'use client';

import { trpc } from '@/lib/trpc/client';
import { formatDateTime } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';
import { FileText, LockKeyhole } from 'lucide-react';

export function RecordDetailClient({ recordId }: { recordId: string }) {
  const { data: record, isLoading, error } = trpc.records.getDecryptedContent.useQuery({ recordId });

  if (isLoading) {
    return (
      <div className="card h-64 flex flex-col items-center justify-center text-center animate-pulse">
        <LockKeyhole className="w-8 h-8 text-muted mb-4" />
        <p className="text-lg font-bold text-foreground">Decrypting Record...</p>
        <p className="text-sm text-muted">Retrieving plaintext payload via AES-256-GCM.</p>
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="card border-red bg-red/5">
        <h2 className="text-red font-bold">Decryption Failed</h2>
        <p className="text-sm text-muted mt-2">{error?.message || 'Record not found or corrupted.'}</p>
      </div>
    );
  }

  return (
    <div className="card space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-blue/10 flex items-center justify-center shrink-0 text-blue">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground capitalize">
              {record.recordType.replace('_', ' ').toLowerCase()}
            </h2>
            <p className="text-xs text-muted font-mono">{formatDateTime(record.createdAt)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {record.diagnosisCodes.map((code) => (
            <Badge key={code} label={code} />
          ))}
          {record.diagnosisCodes.length === 0 && <span className="text-xs text-muted italic">No ICD-10 Codes</span>}
        </div>
      </div>

      <div className="bg-surface rounded-xl p-6 shadow-inset-neu">
        <div className="prose prose-sm max-w-none text-foreground whitespace-pre-wrap">
          {record.content}
        </div>
      </div>
      
      <div className="flex items-center gap-2 text-2xs text-muted/60 justify-end pt-4">
        <LockKeyhole className="w-3 h-3" />
        <p>End-to-End Encrypted via AES-256-GCM. Decrypted in-memory only.</p>
      </div>
    </div>
  );
}
