'use client';

import { trpc } from '@/lib/trpc/client';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

const RecordVitalsSchema = z.object({
  bpSystolic: z.number().min(0).max(300).optional().or(z.nan()).transform(n => Number.isNaN(n) ? undefined : n),
  bpDiastolic: z.number().min(0).max(200).optional().or(z.nan()).transform(n => Number.isNaN(n) ? undefined : n),
  heartRate: z.number().min(0).max(300).optional().or(z.nan()).transform(n => Number.isNaN(n) ? undefined : n),
  spo2: z.number().min(0).max(100).optional().or(z.nan()).transform(n => Number.isNaN(n) ? undefined : n),
  temperatureF: z.number().min(70).max(110).optional().or(z.nan()).transform(n => Number.isNaN(n) ? undefined : n),
  weightKg: z.number().min(0).max(500).optional().or(z.nan()).transform(n => Number.isNaN(n) ? undefined : n),
  notes: z.string().max(5000).optional(),
}).refine(
  (data) => Object.values(data).some((val) => val !== undefined && val !== ''),
  { message: "Please record at least one vital sign" }
);

type FormData = z.infer<typeof RecordVitalsSchema>;

export function RecordVitalsForm({ patientId, onSuccess, onCancel }: { patientId: string, onSuccess: () => void, onCancel: () => void }) {
  const recordVitals = trpc.vitals.record.useMutation({
    onSuccess: () => onSuccess(),
  });

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(RecordVitalsSchema),
  });

  const onSubmit = (data: FormData) => {
    recordVitals.mutate({ patientId, ...data });
  };

  return (
    <div className="card-inset mb-6">
      <h3 className="text-xl font-bold text-foreground mb-6">Record New Vitals</h3>
      
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">BP Systolic</label>
            <div className="relative">
              <input {...register('bpSystolic', { valueAsNumber: true })} type="number" step="1" className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" />
              <span className="absolute right-3 top-2.5 text-xs text-muted font-mono">mmHg</span>
            </div>
            {errors.bpSystolic && <p className="text-red mt-1 text-xs">{errors.bpSystolic.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">BP Diastolic</label>
            <div className="relative">
              <input {...register('bpDiastolic', { valueAsNumber: true })} type="number" step="1" className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" />
              <span className="absolute right-3 top-2.5 text-xs text-muted font-mono">mmHg</span>
            </div>
            {errors.bpDiastolic && <p className="text-red mt-1 text-xs">{errors.bpDiastolic.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">Heart Rate</label>
            <div className="relative">
              <input {...register('heartRate', { valueAsNumber: true })} type="number" step="1" className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" />
              <span className="absolute right-3 top-2.5 text-xs text-muted font-mono">bpm</span>
            </div>
            {errors.heartRate && <p className="text-red mt-1 text-xs">{errors.heartRate.message}</p>}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">SpO2</label>
            <div className="relative">
              <input {...register('spo2', { valueAsNumber: true })} type="number" step="1" className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" />
              <span className="absolute right-3 top-2.5 text-xs text-muted font-mono">%</span>
            </div>
            {errors.spo2 && <p className="text-red mt-1 text-xs">{errors.spo2.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">Temperature</label>
            <div className="relative">
              <input {...register('temperatureF', { valueAsNumber: true })} type="number" step="0.1" className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" />
              <span className="absolute right-3 top-2.5 text-xs text-muted font-mono">°F</span>
            </div>
            {errors.temperatureF && <p className="text-red mt-1 text-xs">{errors.temperatureF.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">Weight</label>
            <div className="relative">
              <input {...register('weightKg', { valueAsNumber: true })} type="number" step="0.1" className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" />
              <span className="absolute right-3 top-2.5 text-xs text-muted font-mono">kg</span>
            </div>
            {errors.weightKg && <p className="text-red mt-1 text-xs">{errors.weightKg.message}</p>}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">Notes</label>
          <textarea {...register('notes')} rows={2} className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" />
          {errors.notes && <p className="text-red mt-1 text-xs">{errors.notes.message}</p>}
        </div>

        {(errors.root || recordVitals.error) && (
          <p className="text-red text-sm font-semibold">
            {errors.root?.message || recordVitals.error?.message}
          </p>
        )}

        <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-border">
          <button type="button" onClick={onCancel} className="btn btn-ghost">
            Cancel
          </button>
          <button 
            type="submit" 
            disabled={recordVitals.isPending}
            className="btn btn-primary"
          >
            {recordVitals.isPending ? 'Saving...' : 'Save Vitals'}
          </button>
        </div>
      </form>
    </div>
  );
}
