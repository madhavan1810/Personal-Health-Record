'use client';

import { trpc } from '@/lib/trpc/client';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

const CreatePatientSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  dob: z.string().min(1, 'Date of birth is required'),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  phone: z.string().optional(),
  email: z.string().email('Invalid email address').optional().or(z.literal('')),
});

type FormData = z.infer<typeof CreatePatientSchema>;

export function RegisterPatientForm({ onSuccess, onCancel }: { onSuccess: () => void, onCancel: () => void }) {
  const createPatient = trpc.patients.create.useMutation({
    onSuccess: () => onSuccess(),
  });

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(CreatePatientSchema),
  });

  const onSubmit = (data: FormData) => {
    // Convert empty string email to undefined to pass validation if not provided
    const payload = { ...data };
    if (payload.email === '') delete payload.email;

    createPatient.mutate({
      ...payload,
      allergies: [], // simplified for now
    });
  };

  return (
    <div className="p-6 md:p-8 overflow-y-auto">
      <h3 className="text-xl font-bold text-foreground mb-6 pr-8">Register New Patient</h3>
      
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">First Name</label>
            <input 
              {...register('firstName')} 
              className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" 
            />
            {errors.firstName && <p className="text-red mt-1 text-xs">{errors.firstName.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">Last Name</label>
            <input 
              {...register('lastName')} 
              className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" 
            />
            {errors.lastName && <p className="text-red mt-1 text-xs">{errors.lastName.message}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">Date of Birth</label>
            <input 
              {...register('dob')} 
              type="date" 
              className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" 
            />
            {errors.dob && <p className="text-red mt-1 text-xs">{errors.dob.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">Gender</label>
            <select 
              {...register('gender')} 
              className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent"
            >
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
            {errors.gender && <p className="text-red mt-1 text-xs">{errors.gender.message}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">Phone (Optional)</label>
            <input 
              {...register('phone')} 
              className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" 
            />
            {errors.phone && <p className="text-red mt-1 text-xs">{errors.phone.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground-secondary uppercase mb-1">Email (Optional)</label>
            <input 
              {...register('email')} 
              type="email" 
              className="w-full px-4 py-2 rounded-xl outline-none bg-surface shadow-neu-in-sm focus-visible:ring-1 focus-visible:ring-accent" 
            />
            {errors.email && <p className="text-red mt-1 text-xs">{errors.email.message}</p>}
          </div>
        </div>

        {createPatient.error && (
          <p className="text-red text-sm font-semibold">{createPatient.error.message}</p>
        )}

        <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-border">
          <button type="button" onClick={onCancel} className="btn btn-ghost">
            Cancel
          </button>
          <button 
            type="submit" 
            disabled={createPatient.isPending}
            className="btn btn-primary bg-green hover:bg-green shadow-status-green"
          >
            {createPatient.isPending ? 'Registering...' : 'Register Patient'}
          </button>
        </div>
      </form>
    </div>
  );
}
