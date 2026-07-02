'use client';

import { useState } from 'react';
import { trpc } from '@/lib/trpc/client';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';

const UpdateUserSchema = z.object({
  role: z.enum(['ADMIN', 'DOCTOR', 'NURSE', 'PATIENT', 'RECEPTIONIST', 'LAB_TECH']),
});

export function UpdateUserForm({ 
  userId, 
  currentRole, 
  onSuccess, 
  onCancel 
}: { 
  userId: string, 
  currentRole: string,
  onSuccess: () => void, 
  onCancel: () => void 
}) {
  const [error, setError] = useState('');
  
  const updateUser = trpc.admin.updateUser.useMutation({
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
      const parsed = UpdateUserSchema.parse(data);
      updateUser.mutate({
        userId,
        ...parsed
      });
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
        <label className="text-sm font-medium">Role</label>
        <select name="role" defaultValue={currentRole} required className="input w-full bg-white">
          <option value="DOCTOR">Doctor</option>
          <option value="NURSE">Nurse</option>
          <option value="RECEPTIONIST">Receptionist</option>
          <option value="LAB_TECH">Lab Technician</option>
          <option value="PATIENT">Patient</option>
          <option value="ADMIN">Admin</option>
        </select>
        <p className="text-xs text-muted">Updating this value will change the user's permissions immediately.</p>
      </div>

      <div className="flex justify-end space-x-3 pt-4">
        <button type="button" onClick={onCancel} className="btn btn-secondary" disabled={updateUser.isPending}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={updateUser.isPending}>
          {updateUser.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          Update Role
        </button>
      </div>
    </form>
  );
}
