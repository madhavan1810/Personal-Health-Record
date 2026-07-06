import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';

export default async function NurseDashboard() {
  const session = await auth();

  if (session?.user?.role !== 'NURSE') {
    redirect('/unauthorized');
  }

  const nurseId = session.user.id;
  const clinicId = session.user.clinicId!;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  // Patients assigned to this nurse who have no vitals recorded today
  const [patientsAwaitingVitals, vitalsRecordedToday] = await Promise.all([
    prisma.patient.count({
      where: {
        clinicId,
        assignedNurseId: nurseId,
        deletedAt: null,
        vitals: { none: { recordedAt: { gte: startOfToday } } },
      },
    }),
    prisma.vitals.count({
      where: {
        clinicId,
        recordedById: nurseId,
        recordedAt: { gte: startOfToday },
      },
    }),
  ]);

  return (
    <div className="p-8 space-y-6">
      <header className="mb-10">
        <h1 className="text-3xl font-bold text-[#1E2035] tracking-tight">Nurse Station</h1>
        <p className="text-[#9898B8] mt-1 text-sm font-medium">Pending vitals and patient metrics</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-3xl p-6 bg-[#F2F4FA] shadow-[6px_6px_12px_#C8CAD4,-6px_-6px_12px_#FFFFFF]">
          <h3 className="text-lg font-bold text-[#1E2035] mb-2">Patients Awaiting Vitals</h3>
          <p className="text-3xl font-black text-[#E84545]">{patientsAwaitingVitals}</p>
          <p className="text-xs text-[#9898B8] mt-1">Assigned patients with no vitals recorded today</p>
        </div>
        <div className="rounded-3xl p-6 bg-[#F2F4FA] shadow-[6px_6px_12px_#C8CAD4,-6px_-6px_12px_#FFFFFF]">
          <h3 className="text-lg font-bold text-[#1E2035] mb-2">Vitals Recorded Today</h3>
          <p className="text-3xl font-black text-[#27AE60]">{vitalsRecordedToday}</p>
          <p className="text-xs text-[#9898B8] mt-1">Entries logged by you since midnight</p>
        </div>
      </div>
    </div>
  );
}
