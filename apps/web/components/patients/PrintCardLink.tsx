'use client';

export function PrintCardLink({ patientId }: { patientId: string }) {
  return (
    <a
      href={`/api/patient-card/${patientId}`}
      target="_blank"
      className="px-3 py-1.5 text-accent bg-surface-hover rounded-md text-xs font-bold hover:bg-border transition-colors"
      onClick={(e) => e.stopPropagation()}
    >
      Print ID Card
    </a>
  );
}
