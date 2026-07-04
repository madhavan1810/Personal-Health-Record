import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { tenantStorage } from '@/lib/prisma';
import { TopBar } from '@/components/layout/TopBar';
import Link from 'next/link';
import { RecordDetailClient } from './RecordDetailClient';

export async function generateMetadata({ params }: { params: Promise<{ id: string; recordId: string }> }) {
  const { recordId } = await params;
  return { title: `Clinical Note ${recordId.split('-')[0]}` };
}

export default async function RecordDetailPage({ params }: { params: Promise<{ id: string; recordId: string }> }) {
  const { id: patientId, recordId } = await params;
  const session = await auth();
  
  if (!session?.user || !['DOCTOR', 'NURSE', 'ADMIN'].includes(session.user.role)) redirect('/unauthorized');
  if (!session.user.clinicId) redirect('/unauthorized');

  const patient = await tenantStorage.run(session.user.clinicId!, async () => { return prisma.patient.findUnique({
    where: { id: patientId, clinicId: session.user.clinicId! },
    select: { firstName: true, lastName: true, mrn: true }
  }); });

  if (!patient) notFound();

  return (
    <>
      <TopBar 
        title={`Clinical Note`} 
        subtitle={`${patient.firstName} ${patient.lastName} (MRN: ${patient.mrn})`}
        actions={
          <Link href={`/doctor/patients/${patientId}`} className="btn btn-neu text-xs py-2">
            Back to Chart
          </Link>
        }
      />
      <div className="p-6 max-w-4xl mx-auto">
        <RecordDetailClient recordId={recordId} />
      </div>
    </>
  );
}
