'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { trpc } from '@/lib/trpc/client';
import { toast } from 'sonner';

const schema = z.object({
  resultValue: z.string().min(1, 'Result value is required').max(500),
  unit: z.string().max(50).optional(),
  referenceRangeLow: z.number().optional().or(z.nan()),
  referenceRangeHigh: z.number().optional().or(z.nan()),
  isAbnormal: z.boolean().default(false),
});

type FormValues = z.infer<typeof schema>;

export function RecordLabResultClient({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { isAbnormal: false }
  });

  const recordResultMutation = trpc.labs.recordResult.useMutation({
    onSuccess: () => {
      toast.success('Lab result recorded successfully');
      router.refresh();
    },
    onError: (err) => {
      toast.error(err.message || 'Failed to record result');
      setIsSubmitting(false);
    }
  });

  const onSubmit = async (data: FormValues) => {
    setIsSubmitting(true);
    await recordResultMutation.mutateAsync({
      orderId,
      resultValue: data.resultValue,
      unit: data.unit,
      referenceRangeLow: isNaN(data.referenceRangeLow as number) ? undefined : data.referenceRangeLow,
      referenceRangeHigh: isNaN(data.referenceRangeHigh as number) ? undefined : data.referenceRangeHigh,
      isAbnormal: data.isAbnormal,
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="label">Result Value <span className="text-red">*</span></label>
          <input
            {...register('resultValue')}
            type="text"
            className="input-neu w-full"
            placeholder="e.g. 14.5 or Positive"
          />
          {errors.resultValue && <p className="text-xs text-red mt-1">{errors.resultValue.message}</p>}
        </div>
        
        <div>
          <label className="label">Unit</label>
          <input
            {...register('unit')}
            type="text"
            className="input-neu w-full"
            placeholder="e.g. mg/dL, g/L"
          />
          {errors.unit && <p className="text-xs text-red mt-1">{errors.unit.message}</p>}
        </div>

        <div>
          <label className="label">Reference Range Low</label>
          <input
            {...register('referenceRangeLow', { valueAsNumber: true })}
            type="number"
            step="any"
            className="input-neu w-full"
            placeholder="Optional numeric lower bound"
          />
        </div>

        <div>
          <label className="label">Reference Range High</label>
          <input
            {...register('referenceRangeHigh', { valueAsNumber: true })}
            type="number"
            step="any"
            className="input-neu w-full"
            placeholder="Optional numeric upper bound"
          />
        </div>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <input
          {...register('isAbnormal')}
          type="checkbox"
          id="isAbnormal"
          className="w-5 h-5 accent-accent"
        />
        <label htmlFor="isAbnormal" className="text-sm font-semibold text-foreground cursor-pointer">
          Flag as Abnormal
        </label>
      </div>

      <div className="pt-6">
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn btn-neu w-full md:w-auto px-8"
        >
          {isSubmitting ? 'Saving...' : 'Submit Result'}
        </button>
      </div>
    </form>
  );
}
