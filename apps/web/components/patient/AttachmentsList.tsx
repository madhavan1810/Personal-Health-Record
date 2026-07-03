'use client';

import { useState } from 'react';
import { trpc } from '@/lib/trpc/client';
import { useSession } from 'next-auth/react';
import { FileText, Eye, Loader2 } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';

function AttachmentItem({ attachment }: { attachment: any }) {
  const { data: session } = useSession();
  const [isViewing, setIsViewing] = useState(false);
  const utils = trpc.useUtils();

  const handleView = async () => {
    try {
      setIsViewing(true);
      const { downloadUrl } = await utils.attachments.getDownloadUrl.fetch({ id: attachment.id });
      window.open(downloadUrl, '_blank');
    } catch (err: any) {
      alert(err.message || 'Failed to open attachment');
    } finally {
      setIsViewing(false);
    }
  };

  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-blue-muted flex items-center justify-center shrink-0">
          <FileText className="w-5 h-5 text-blue" />
        </div>
        
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-foreground truncate">{attachment.filename}</p>
          <p className="text-sm text-muted">{formatDateTime(attachment.createdAt)}</p>
          <div className="flex gap-2 mt-1">
            <Badge label={attachment.description || 'OTHER'} />
            <span className="text-xs text-muted flex items-center">
              {(attachment.fileSize / 1024 / 1024).toFixed(2)} MB
            </span>
          </div>
        </div>
        
        <div className="flex flex-col gap-2">
          <button 
            onClick={handleView}
            disabled={isViewing}
            className="flex items-center gap-2 px-4 py-2 bg-blue-muted text-blue font-semibold text-sm rounded-lg hover:bg-blue/20 transition-colors disabled:opacity-50"
          >
            {isViewing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
            View
          </button>
        </div>
      </div>
    </div>
  );
}

export function AttachmentsList({ patientId }: { patientId: string }) {
  const { data, isLoading, error } = trpc.attachments.listByPatient.useQuery(
    { patientId },
    { refetchInterval: 15000 } // Poll every 15s
  );

  if (isLoading) return <div className="p-8 text-center text-muted animate-pulse">Loading attachments...</div>;
  if (error) return <div className="p-8 text-center text-red-500">Failed to load attachments: {error.message}</div>;

  const attachments = data?.attachments || [];

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-bold text-foreground">Clinical Attachments</h3>
      {attachments.length === 0 ? (
        <div className="card">
          <EmptyState icon={FileText} title="No Attachments" description="No files have been uploaded for this patient." />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {attachments.map((a: any) => (
            <AttachmentItem key={a.id} attachment={a} />
          ))}
        </div>
      )}
    </div>
  );
}
