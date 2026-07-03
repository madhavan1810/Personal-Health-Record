import { AdmitPatientStepper } from '@/components/admin/AdmitPatientStepper';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Admit Patient | Admin | MediSafe CHR',
};

export default function AdminAdmitPatientPage() {
  return (
    <div className="p-8">
      <header className="mb-10 text-center">
        <h1 className="text-3xl font-bold text-[#1E2035] tracking-tight">Admit New Patient</h1>
        <p className="text-[#9898B8] mt-1 text-sm font-medium">Follow the wizard to register, assign, and book a patient</p>
      </header>
      
      <AdmitPatientStepper />
    </div>
  );
}
