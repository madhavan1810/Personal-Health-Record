import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { tenantStorage } from '@/lib/prisma';
import { TopBar } from '@/components/layout/TopBar';
import { AdminUsersTable } from './AdminUsersTable';

export const metadata = { title: 'Users — Admin' };

export default async function AdminUsersPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/unauthorized');
  if (!session.user.clinicId) redirect('/unauthorized');

  const users = await tenantStorage.run(session.user.clinicId!, async () => { return prisma.user.findMany({
    where: { clinicId: session.user.clinicId!, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    take: 100,
  }); });

  return (
    <>
      <TopBar title="Staff & Users" subtitle={`${users.length} accounts`} />
      <div className="p-6">
        <AdminUsersTable users={users} />
      </div>
    </>
  );
}
