'use client';

import { useState } from 'react';
import { trpc } from '@/lib/trpc/client';
import { Sparkles, AlertTriangle, Loader2, ShieldAlert } from 'lucide-react';

export function AIAnalysisPanel({ patientId, role }: { patientId: string; role: string }) {
  const [note, setNote] = useState('');

  const analyzeMutation = trpc.ai.analyzeClinicalNote.useMutation();

  if (!['DOCTOR', 'NURSE'].includes(role)) return null;

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (note.trim().length < 50) return;
    analyzeMutation.mutate({ patientId, clinicalNote: note });
  };

  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="w-4 h-4 text-accent" />
        <h2 className="font-bold text-foreground">AI Clinical Decision Support</h2>
      </div>

      <form onSubmit={handleAnalyze} className="space-y-3">
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Paste a de-identified clinical note (min. 50 characters) to get a structured differential diagnosis..."
          rows={5}
          maxLength={10000}
          className="w-full px-4 py-3 text-sm rounded-xl outline-none bg-surface border border-border focus:border-accent"
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">{note.length}/10000 · minimum 50 characters</span>
          <button
            type="submit"
            disabled={note.trim().length < 50 || analyzeMutation.isPending}
            className="btn btn-primary px-6 py-2 text-sm disabled:opacity-50 flex items-center gap-2"
          >
            {analyzeMutation.isPending ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Analyzing...</>
            ) : (
              'Run Analysis'
            )}
          </button>
        </div>
      </form>

      {analyzeMutation.isError && (
        <div className="mt-4 p-3 rounded-lg bg-[#E84545]/10 border border-[#E84545]/20 text-[#E84545] text-xs font-semibold flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {analyzeMutation.error.message}
        </div>
      )}

      {analyzeMutation.isSuccess && (
        <div className="mt-4 p-3 rounded-lg bg-[#27AE60]/10 border border-[#27AE60]/20 text-[#27AE60] text-xs font-semibold">
          Analysis saved to this patient's chart as an AI_SUMMARY record. Refresh Medical Records above to view it.
        </div>
      )}

      {!analyzeMutation.isSuccess && !analyzeMutation.isPending && (
        <p className="text-xs text-muted mt-3 flex items-center gap-1">
          <ShieldAlert className="w-3 h-3" />
          This tool never diagnoses — it only proposes a differential for the attending clinician to review.
        </p>
      )}
    </div>
  );
}
