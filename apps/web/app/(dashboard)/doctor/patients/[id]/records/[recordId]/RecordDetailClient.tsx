'use client';

import { ClinicalRecordViewer } from '@/components/records/ClinicalRecordViewer';

export function RecordDetailClient({ recordId }: { recordId: string }) {
  return <ClinicalRecordViewer recordId={recordId} />;
}
