'use client';

import { useState } from 'react';
import { formatDate } from '@/lib/utils';
import { UserPlus, Edit2 } from 'lucide-react';
import { ProvisionUserForm } from '@/components/forms/ProvisionUserForm';
import { UpdateUserForm } from '@/components/forms/UpdateUserForm';
import { useRouter } from 'next/navigation';

export function AdminUsersTable({ users }: { users: any[] }) {
  const router = useRouter();
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [editingUser, setEditingUser] = useState<{ id: string, role: string } | null>(null);

  const handleSuccess = () => {
    setShowProvisionModal(false);
    setEditingUser(null);
    router.refresh();
  };

  return (
    <>
      <div className="flex justify-end mb-4">
        <button 
          onClick={() => setShowProvisionModal(true)} 
          className="btn btn-primary btn-sm flex items-center gap-2"
        >
          <UserPlus className="w-4 h-4" />
          Provision User
        </button>
      </div>
      
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
                <th>MFA Enabled</th>
                <th>Status</th>
                <th>Created</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u: any) => (
                <tr key={u.id} className="hover:bg-surface-hover">
                  <td className="font-semibold text-foreground">{u.email}</td>
                  <td><span className="badge badge-accent">{u.role}</span></td>
                  <td>{u.mfaEnabled ? <span className="text-green-600">Yes</span> : <span className="text-muted">No</span>}</td>
                  <td>
                    {u.lockedUntil && new Date(u.lockedUntil) > new Date() 
                      ? <span className="text-red-500 font-semibold">Locked</span>
                      : <span className="text-green-600">Active</span>}
                  </td>
                  <td className="text-xs text-muted">{formatDate(u.createdAt)}</td>
                  <td className="text-right space-x-2">
                    <button 
                      onClick={() => setEditingUser({ id: u.id, role: u.role })}
                      className="btn btn-secondary btn-sm p-2"
                      title="Edit Role"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr><td colSpan={6} className="text-center text-muted py-10">No users found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showProvisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface p-6 rounded-lg shadow-xl w-full max-w-md">
            <h2 className="text-lg font-bold mb-4">Provision New User</h2>
            <ProvisionUserForm 
              onSuccess={handleSuccess} 
              onCancel={() => setShowProvisionModal(false)} 
            />
          </div>
        </div>
      )}

      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface p-6 rounded-lg shadow-xl w-full max-w-md">
            <h2 className="text-lg font-bold mb-4">Update User Role</h2>
            <UpdateUserForm 
              userId={editingUser.id}
              currentRole={editingUser.role}
              onSuccess={handleSuccess} 
              onCancel={() => setEditingUser(null)} 
            />
          </div>
        </div>
      )}
    </>
  );
}
