import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { TopBar } from '@/components/layout/TopBar';
import { formatDate, calculateAge } from '@/lib/utils';
import { EmptyState } from '@/components/ui/EmptyState';
import { Users, Search, ScanLine } from 'lucide-react';
import Link from 'next/link';
import { RegisterPatientAction } from '@/components/patients/RegisterPatientAction';

export const metadata = { title: 'Patients — Receptionist' };

export default async function ReceptionistPatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const session = await auth();
  const { search } = await searchParams;
  if (!session?.user || !['RECEPTIONIST', 'ADMIN'].includes(session.user.role)) redirect('/unauthorized');

  let searchUUID: string | undefined;
  if (search) {
    if (search.startsWith('chr:patient:')) {
      searchUUID = search.replace('chr:patient:', '');
    } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(search)) {
      searchUUID = search;
    }
  }

  const patients = await prisma.patient.findMany({
    where: { 
      clinicId: session.user.clinicId!, 
      deletedAt: null,
      ...(search ? {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
          { mrn: { contains: search, mode: 'insensitive' } },
          ...(searchUUID ? [{ id: searchUUID }] : []),
        ]
      } : {})
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true, mrn: true, firstName: true, lastName: true,
      dob: true, gender: true, phone: true, createdAt: true,
      _count: { select: { appointments: { where: { status: 'PENDING' } } } },
    },
  });

  return (
    <>
      <TopBar title="All Patients" subtitle={`${patients.length} registered`} actions={<RegisterPatientAction />} />
      <div className="p-6 space-y-6">
        
        {/* Search Bar */}
        <form className="flex flex-col sm:flex-row items-center gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input 
              name="search"
              type="text" 
              defaultValue={search || ''}
              placeholder="Search by name, phone, or scan QR..." 
              className="w-full pl-12 pr-4 py-3 rounded-xl bg-surface border border-border focus:border-accent outline-none text-foreground shadow-neu-in-sm"
            />
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-muted bg-surface px-4 py-3 rounded-xl shadow-neu-out-sm shrink-0">
            <ScanLine className="w-4 h-4 text-accent" />
            <span>Scan patient QR code to search</span>
          </div>
          <button type="submit" className="btn btn-primary px-6 py-3">Search</button>
        </form>

        {patients.length === 0 ? (
          <div className="card">
            <EmptyState icon={Users} title="No Patients" description="No patients registered yet." />
          </div>
        ) : (
          <div className="card p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead><tr>
                  <th>MRN</th><th>Name</th><th>Age</th><th>Phone</th>
                  <th>Upcoming Appts</th><th>Registered</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {patients.map((p: any) => (
                    <tr key={p.id}>
                      <td><span className="font-mono text-xs text-accent">{p.mrn}</span></td>
                      <td className="font-semibold text-foreground">{p.firstName} {p.lastName}</td>
                      <td>{calculateAge(p.dob)}y / {p.gender}</td>
                      <td className="font-mono text-xs">{p.phone ?? '—'}</td>
                      <td>{p._count.appointments > 0 ? <span className="badge badge-blue"><span className="badge-dot" />{p._count.appointments}</span> : <span className="text-muted text-xs">None</span>}</td>
                      <td className="text-xs text-muted">{formatDate(p.createdAt)}</td>
                      <td>
                        <a
                          href={`/api/patient-card/${p.id}`}
                          target="_blank"
                          className="px-3 py-1.5 text-accent bg-surface-hover rounded-md text-xs font-bold hover:bg-border transition-colors"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Print ID Card
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
