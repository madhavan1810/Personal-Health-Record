'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { trpc } from '@/lib/trpc/client';
import { DoctorSelect } from '@/components/forms/DoctorSelect';

export function PatientBookingForm({ patientId, onBooked }: { patientId: string; onBooked?: () => void }) {
  const router = useRouter();
  const [doctorId, setDoctorId] = useState('');
  const [appointmentType, setAppointmentType] = useState('CONSULTATION');
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('');
  const [reason, setReason] = useState('');

  const createMutation = trpc.appointments.create.useMutation({
    onSuccess: () => {
      setDoctorId('');
      setStartTime('');
      setReason('');
      router.refresh();
      if (onBooked) onBooked();
    },
    onError: (err) => {
      alert(err.message);
    }
  });

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctorId || !startTime || !selectedDate) return;
    
    // Construct ISO string for the selected time on the selected date
    const startIso = new Date(`${selectedDate}T${startTime}:00.000Z`).toISOString();
    
    createMutation.mutate({
      patientId, // Server overrides this securely for patients, but schema requires it
      doctorId,
      scheduledStart: startIso,
      durationMinutes: 30, // Default duration
      chiefComplaint: reason,
      appointmentType: appointmentType as any,
    });
  };

  return (
    <div className="rounded-3xl p-6 mb-8" style={{ background: '#F2F4FA', boxShadow: '6px 6px 12px #C8CAD4, -6px -6px 12px #FFFFFF' }}>
      <h2 className="text-xl font-bold text-[#1E2035] mb-6">Book New Appointment</h2>
      <form onSubmit={handleBook} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        <div className="space-y-2">
          <label className="text-xs font-bold text-[#9898B8] uppercase">Doctor</label>
          <DoctorSelect 
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none"
            style={{ background: '#EEF0F5', boxShadow: 'inset 4px 4px 8px #C8CAD4, inset -4px -4px 8px #FFFFFF' }}
            required
          />
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-[#9898B8] uppercase">Type</label>
          <select 
            value={appointmentType}
            onChange={(e) => setAppointmentType(e.target.value)}
            className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none"
            style={{ background: '#EEF0F5', boxShadow: 'inset 4px 4px 8px #C8CAD4, inset -4px -4px 8px #FFFFFF' }}
            required
          >
            <option value="CONSULTATION">Consultation</option>
            <option value="FOLLOW_UP">Follow Up</option>
            <option value="PROCEDURE">Procedure</option>
            <option value="EMERGENCY">Emergency</option>
            <option value="LAB_REVIEW">Lab Review</option>
          </select>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-[#9898B8] uppercase">Date</label>
          <input 
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full px-4 py-3 text-sm text-[#5A5A7A] rounded-xl outline-none"
            style={{ background: '#EEF0F5', boxShadow: 'inset 4px 4px 8px #C8CAD4, inset -4px -4px 8px #FFFFFF' }}
            required
            min={new Date().toISOString().split('T')[0]}
          />
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-[#9898B8] uppercase">Time</label>
          <input 
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none"
            style={{ background: '#EEF0F5', boxShadow: 'inset 4px 4px 8px #C8CAD4, inset -4px -4px 8px #FFFFFF' }}
            required
          />
        </div>

        <div className="space-y-2 md:col-span-2">
          <label className="text-xs font-bold text-[#9898B8] uppercase">Chief Complaint (Optional)</label>
          <input 
            type="text"
            placeholder="Brief reason for visit"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none"
            style={{ background: '#EEF0F5', boxShadow: 'inset 4px 4px 8px #C8CAD4, inset -4px -4px 8px #FFFFFF' }}
          />
        </div>

        <div className="md:col-span-2 pt-4 flex justify-end">
          <button 
            type="submit"
            disabled={createMutation.isPending}
            className="px-8 py-3 text-white font-semibold text-sm rounded-xl transition-all hover:-translate-y-0.5 active:scale-95 disabled:opacity-50"
            style={{ background: '#FF6B35', boxShadow: '4px 4px 8px #C8CAD4, -4px -4px 8px #FFFFFF' }}
          >
            {createMutation.isPending ? 'Booking...' : 'Book Appointment'}
          </button>
        </div>
      </form>
    </div>
  );
}
