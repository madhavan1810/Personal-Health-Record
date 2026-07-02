'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { UserPlus, X } from 'lucide-react';
import { RegisterPatientForm } from '@/components/forms/RegisterPatientForm';
import { useRouter } from 'next/navigation';

export function RegisterPatientAction() {
  const [showForm, setShowForm] = useState(false);
  const router = useRouter();

  const handleSuccess = () => {
    setShowForm(false);
    router.refresh(); // Refresh the server component page data
  };

  return (
    <>
      <button 
        onClick={() => setShowForm(true)}
        className="btn btn-primary btn-sm"
      >
        <UserPlus className="w-4 h-4" /> Register
      </button>

      {showForm && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 sm:p-6">
          <div className="relative w-full max-w-2xl rounded-3xl animate-in fade-in zoom-in-95 duration-200 shadow-neu-out-lg flex flex-col max-h-[95vh]" style={{ background: 'var(--color-surface)' }}>
            <button 
              onClick={() => setShowForm(false)}
              className="absolute top-6 right-6 p-2 rounded-full hover:bg-black/5 transition-colors z-10"
            >
              <X className="w-5 h-5 text-foreground-secondary" />
            </button>
            <RegisterPatientForm 
              onSuccess={handleSuccess}
              onCancel={() => setShowForm(false)}
            />
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
