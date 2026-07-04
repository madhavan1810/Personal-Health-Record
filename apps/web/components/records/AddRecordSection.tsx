'use client';

import { useState } from 'react';
import { ClinicalRecordForm } from '@/components/records/ClinicalRecordForm';
import { Plus, X } from 'lucide-react';

const DOCTOR_RECORD_TYPES = [
  { value: 'SOAP_NOTE', label: 'SOAP Note' },
  { value: 'CONSULTATION', label: 'Consultation' },
  { value: 'PROGRESS_NOTE', label: 'Progress Note' },
  { value: 'DISCHARGE_SUMMARY', label: 'Discharge Summary' },
  { value: 'REFERRAL', label: 'Referral' },
  { value: 'PROCEDURE_NOTE', label: 'Procedure Note' },
] as const;

type RecordType = (typeof DOCTOR_RECORD_TYPES)[number]['value'];

export function AddRecordSection({ patientId, role }: { patientId: string; role: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [recordType, setRecordType] = useState<RecordType>('SOAP_NOTE');

  // Match the same role → allowed record types mapping enforced server-side in records.ts
  const allowedTypes =
    role === 'NURSE'
      ? DOCTOR_RECORD_TYPES.filter((t) => ['PROGRESS_NOTE', 'PROCEDURE_NOTE'].includes(t.value))
      : role === 'ADMIN'
      ? DOCTOR_RECORD_TYPES.filter((t) => ['DISCHARGE_SUMMARY', 'REFERRAL'].includes(t.value))
      : DOCTOR_RECORD_TYPES; // DOCTOR gets all six

  if (allowedTypes.length === 0) return null;

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-bold text-foreground">New Clinical Record</h2>
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="btn btn-neu text-xs py-2 px-4 flex items-center gap-2"
        >
          {isOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {isOpen ? 'Cancel' : 'Add Record'}
        </button>
      </div>

      {isOpen && (
        <div className="space-y-4">
          <div>
            <label className="label text-2xs">Record Type</label>
            <select
              value={recordType}
              onChange={(e) => setRecordType(e.target.value as RecordType)}
              className="w-full px-4 py-2.5 text-sm rounded-xl outline-none bg-surface border border-border focus:border-accent"
            >
              {allowedTypes.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <ClinicalRecordForm
            patientId={patientId}
            recordType={recordType}
            onSuccess={() => setIsOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
