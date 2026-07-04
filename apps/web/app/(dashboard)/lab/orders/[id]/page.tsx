import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { tenantStorage } from '@/lib/prisma';
import { TopBar } from '@/components/layout/TopBar';
import { formatDateTime } from '@/lib/utils';
import Link from 'next/link';
import { RecordLabResultClient } from './RecordLabResultClient';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Lab Order ${id.split('-')[0]}` };
}

export default async function LabOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  
  if (!session?.user || !['LAB_TECH', 'ADMIN', 'DOCTOR'].includes(session.user.role)) redirect('/unauthorized');
  if (!session.user.clinicId) redirect('/unauthorized');

  const order = await tenantStorage.run(session.user.clinicId!, async () => { return prisma.labResult.findUnique({
    where: { id, clinicId: session.user.clinicId! },
    include: {
      patient: { select: { firstName: true, lastName: true, mrn: true, gender: true, dob: true } },
      orderedBy: { select: { email: true } },
    }
  }); });

  if (!order) notFound();

  const isPending = order.status === 'PENDING';

  return (
    <>
      <TopBar 
        title={`Lab Order: ${order.testName}`} 
        subtitle={`Ordered by ${order.orderedBy.email} on ${formatDateTime(order.createdAt)}`}
        actions={
          <Link href="/lab/orders" className="btn btn-neu text-xs py-2">
            Back to Queue
          </Link>
        }
      />
      <div className="p-6 max-w-4xl mx-auto space-y-6">
        
        {/* Patient Info Card */}
        <div className="card grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="label text-2xs">Patient Name</p>
            <p className="text-sm font-semibold">{order.patient.firstName} {order.patient.lastName}</p>
          </div>
          <div>
            <p className="label text-2xs">MRN</p>
            <p className="text-sm font-mono text-accent">{order.patient.mrn}</p>
          </div>
          <div>
            <p className="label text-2xs">Gender</p>
            <p className="text-sm">{order.patient.gender}</p>
          </div>
          <div>
            <p className="label text-2xs">Status</p>
            <p className="text-sm font-bold text-blue">{order.status}</p>
          </div>
        </div>

        {isPending ? (
          <div className="card">
            <h2 className="text-lg font-bold text-foreground mb-4">Enter Results</h2>
            <RecordLabResultClient orderId={order.id} />
          </div>
        ) : (
          <div className="card">
            <h2 className="text-lg font-bold text-foreground mb-4">Result Details</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="label text-2xs">Value</p>
                <p className="text-base font-semibold">{order.resultValue} {order.unit}</p>
              </div>
              <div>
                <p className="label text-2xs">Reference Range</p>
                <p className="text-sm text-muted">
                  {order.referenceRangeLow !== null ? order.referenceRangeLow : '—'} - {order.referenceRangeHigh !== null ? order.referenceRangeHigh : '—'} {order.unit}
                </p>
              </div>
              <div>
                <p className="label text-2xs">Abnormal Flag</p>
                <p className={`text-sm font-bold ${order.isAbnormal ? 'text-red' : 'text-green'}`}>
                  {order.isAbnormal ? 'YES' : 'NO'}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
