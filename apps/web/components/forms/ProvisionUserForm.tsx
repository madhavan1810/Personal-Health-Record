'use client';

import { useState } from 'react';
import { trpc } from '@/lib/trpc/client';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';

const PasswordSchema = z
  .string()
  .min(8, 'At least 8 characters')
  .regex(/[A-Z]/, 'Must contain uppercase letter')
  .regex(/[a-z]/, 'Must contain lowercase letter')
  .regex(/[0-9]/, 'Must contain number')
  .regex(/[^A-Za-z0-9]/, 'Must contain special character');

const CreateStaffSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: PasswordSchema,
  role: z.enum(['ADMIN', 'DOCTOR', 'NURSE', 'PATIENT', 'RECEPTIONIST', 'LAB_TECH']),
});

export function ProvisionUserForm({ onSuccess, onCancel }: { onSuccess: () => void, onCancel: () => void }) {
  const [error, setError] = useState('');
  
  const createStaff = trpc.user.createStaff.useMutation({
    onSuccess: () => {
      onSuccess();
    },
    onError: (err) => {
      setError(err.message);
    }
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());
    
    try {
      const parsed = CreateStaffSchema.parse(data);
      createStaff.mutate(parsed);
    } catch (err) {
      if (err instanceof z.ZodError) {
        setError(err.errors[0].message);
      } else {
        setError('An unexpected error occurred');
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <div className="p-3 text-sm text-red-600 bg-red-50 rounded-md border border-red-200">{error}</div>}
      
      <div className="space-y-1">
        <label className="text-sm font-medium">Email</label>
        <input 
          type="email" 
          name="email" 
          required 
          className="input w-full"
          placeholder="staff@clinic.com"
        />
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Password</label>
        <input 
          type="password" 
          name="password" 
          required 
          className="input w-full"
          placeholder="At least 8 characters..."
        />
        <p className="text-xs text-muted">Must contain uppercase, lowercase, number, and special character.</p>
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Role</label>
        <select name="role" required className="input w-full bg-white">
          <option value="DOCTOR">Doctor</option>
          <option value="NURSE">Nurse</option>
          <option value="RECEPTIONIST">Receptionist</option>
          <option value="LAB_TECH">Lab Technician</option>
          <option value="ADMIN">Admin</option>
        </select>
      </div>

      <div className="flex justify-end space-x-3 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary" disabled={createStaff.isPending}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={createStaff.isPending}>
          {createStaff.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          Provision
        </button>
      </div>
    </form>
  );
}
