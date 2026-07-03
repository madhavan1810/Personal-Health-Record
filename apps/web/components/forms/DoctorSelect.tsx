"use client";

import { trpc } from '@/lib/trpc/client';
import { Loader2 } from 'lucide-react';

interface DoctorSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  name?: string;
  required?: boolean;
}

export function DoctorSelect({ name = "doctorId", required = true, ...props }: DoctorSelectProps) {
  const { data: doctors, isLoading, error } = trpc.user.listDoctors.useQuery();

  if (isLoading) {
    return (
      <div className="relative">
        <select disabled className="input w-full bg-white appearance-none pr-10">
          <option>Loading doctors...</option>
        </select>
        <Loader2 className="w-4 h-4 animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
      </div>
    );
  }

  if (error) {
    return (
      <select disabled className="input w-full bg-red-50 text-red-500 border-red-200">
        <option>Error loading doctors</option>
      </select>
    );
  }

  if (!doctors || doctors.length === 0) {
    return (
      <select disabled className="input w-full bg-white">
        <option>No doctors available</option>
      </select>
    );
  }

  return (
    <select name={name} required={required} className="input w-full bg-white" {...props}>
      <option value="">Select a doctor...</option>
      {doctors.map((doctor) => (
        <option key={doctor.id} value={doctor.id}>
          {doctor.email}
        </option>
      ))}
    </select>
  );
}
