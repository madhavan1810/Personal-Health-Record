'use client';

import { useState } from 'react';
import { trpc } from '@/lib/trpc/client';
import { useRouter } from 'next/navigation';
import { ClinicalRecordForm } from '@/components/records/ClinicalRecordForm';
import { UserPlus, Calendar, UserCheck, FileText, CheckCircle, ChevronRight, Loader2 } from 'lucide-react';

export function AdmitPatientStepper() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  
  // Step 1: Patient Search / Creation
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  
  const [newPatient, setNewPatient] = useState({
    firstName: '',
    lastName: '',
    dob: '',
    gender: 'MALE' as 'MALE' | 'FEMALE' | 'OTHER',
    phone: '',
    email: '',
  });

  // Step 2: Clinic Assignment
  const [assignedDoctorId, setAssignedDoctorId] = useState('');
  const [assignedNurseId, setAssignedNurseId] = useState('');

  // Step 3: Initial Booking
  const [scheduledStart, setScheduledStart] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [appointmentType, setAppointmentType] = useState<'CONSULTATION' | 'FOLLOW_UP' | 'PROCEDURE' | 'EMERGENCY' | 'LAB_REVIEW'>('CONSULTATION');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [createdAppointmentId, setCreatedAppointmentId] = useState<string | null>(null);

  // Queries
  const { data: searchResults, isFetching: isSearching } = trpc.patients.list.useQuery(
    { search: searchQuery, limit: 5 },
    { enabled: searchQuery.length > 2 }
  );
  
  const { data: doctors } = trpc.user.listDoctors.useQuery();
  const { data: nurses } = trpc.user.listNurses.useQuery();

  // Mutations
  const createPatient = trpc.patients.create.useMutation();
  const updatePatient = trpc.patients.update.useMutation();
  const createAppointment = trpc.appointments.create.useMutation();

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (newPatient.phone && searchResults?.patients) {
      const isDuplicatePhone = searchResults.patients.some(p => p.phone === newPatient.phone);
      if (isDuplicatePhone) {
        const proceed = window.confirm("Patient with this phone number already exists. Proceed?");
        if (!proceed) return;
      }
    }

    try {
      const patient = await createPatient.mutateAsync(newPatient);
      setSelectedPatientId(patient.id);
      setStep(2);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleAssignClinic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId) return;
    try {
      await updatePatient.mutateAsync({
        id: selectedPatientId,
        assignedDoctorId: assignedDoctorId || undefined,
        assignedNurseId: assignedNurseId || undefined,
      });
      setStep(3);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId || !assignedDoctorId) {
      alert('Doctor assignment is required for booking.');
      return;
    }
    try {
      const apt = await createAppointment.mutateAsync({
        patientId: selectedPatientId,
        doctorId: assignedDoctorId,
        scheduledStart: new Date(scheduledStart).toISOString(),
        durationMinutes,
        appointmentType,
        chiefComplaint,
      });
      setCreatedAppointmentId(apt.id);
      setStep(4);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const steps = [
    { num: 1, title: 'Patient Registration', icon: UserPlus },
    { num: 2, title: 'Assign Clinicians', icon: UserCheck },
    { num: 3, title: 'Initial Booking', icon: Calendar },
    { num: 4, title: 'Intake Notes', icon: FileText },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Stepper Header */}
      <div className="flex items-center justify-between mb-8 relative">
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-[#EEF0F5] -z-10 rounded-full"></div>
        <div className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-[#4A90D9] -z-10 rounded-full transition-all duration-300" style={{ width: `${((step - 1) / 3) * 100}%` }}></div>
        
        {steps.map((s) => {
          const isActive = step === s.num;
          const isPast = step > s.num;
          return (
            <div key={s.num} className="flex flex-col items-center bg-[#F2F4FA] px-2">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold transition-colors ${isActive ? 'bg-[#4A90D9] text-white shadow-[0_0_15px_rgba(74,144,217,0.5)]' : isPast ? 'bg-[#27AE60] text-white' : 'bg-[#EEF0F5] text-[#9898B8] shadow-[inset_2px_2px_5px_#C8CAD4,inset_-2px_-2px_5px_#FFFFFF]'}`}>
                {isPast ? <CheckCircle className="w-6 h-6" /> : <s.icon className="w-5 h-5" />}
              </div>
              <span className={`text-xs font-bold mt-2 ${isActive || isPast ? 'text-[#1E2035]' : 'text-[#9898B8]'}`}>{s.title}</span>
            </div>
          );
        })}
      </div>

      <div className="rounded-3xl p-8" style={{ background: '#F2F4FA', boxShadow: '6px 6px 12px #C8CAD4, -6px -6px 12px #FFFFFF' }}>
        
        {/* STEP 1: Search & Register */}
        {step === 1 && (
          <div className="space-y-6">
            <h2 className="text-xl font-bold text-[#1E2035]">Select or Register Patient</h2>
            
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#9898B8] uppercase">Search Existing Patients</label>
              <input
                type="text"
                placeholder="Search by name, email, or MRN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none"
                style={{ background: '#EEF0F5', boxShadow: 'inset 4px 4px 8px #C8CAD4, inset -4px -4px 8px #FFFFFF' }}
              />
              {isSearching && <p className="text-xs text-muted animate-pulse">Searching...</p>}
              
              {searchResults?.patients && searchResults.patients.length > 0 && (
                <div className="mt-2 space-y-2">
                  {searchResults.patients.map((p) => (
                    <div 
                      key={p.id} 
                      onClick={() => {
                        setSelectedPatientId(p.id);
                        setStep(2);
                      }}
                      className="p-3 bg-white rounded-lg shadow-sm border border-border cursor-pointer hover:border-blue transition-colors flex justify-between items-center"
                    >
                      <div>
                        <p className="font-bold text-sm text-foreground">{p.firstName} {p.lastName}</p>
                        <p className="text-xs text-muted font-mono">{p.mrn}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="relative py-4">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-[#C8CAD4]"></div></div>
              <div className="relative flex justify-center"><span className="bg-[#F2F4FA] px-4 text-xs text-[#9898B8] font-bold uppercase">Or register new</span></div>
            </div>

            <form onSubmit={handleCreatePatient} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#9898B8] uppercase">First Name *</label>
                <input required type="text" value={newPatient.firstName} onChange={e => setNewPatient({...newPatient, firstName: e.target.value})} className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#9898B8] uppercase">Last Name *</label>
                <input required type="text" value={newPatient.lastName} onChange={e => setNewPatient({...newPatient, lastName: e.target.value})} className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#9898B8] uppercase">Date of Birth *</label>
                <input required type="date" value={newPatient.dob} onChange={e => setNewPatient({...newPatient, dob: e.target.value})} className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#9898B8] uppercase">Gender *</label>
                <select required value={newPatient.gender} onChange={e => setNewPatient({...newPatient, gender: e.target.value as any})} className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50">
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#9898B8] uppercase">Phone</label>
                <input type="tel" value={newPatient.phone} onChange={e => setNewPatient({...newPatient, phone: e.target.value})} className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#9898B8] uppercase">Email</label>
                <input type="email" value={newPatient.email} onChange={e => setNewPatient({...newPatient, email: e.target.value})} className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50" />
              </div>
              
              <div className="col-span-1 md:col-span-2 pt-4">
                <button type="submit" disabled={createPatient.isPending} className="w-full py-4 text-white font-bold text-sm rounded-xl transition-all hover:-translate-y-0.5 active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2" style={{ background: '#4A90D9', boxShadow: '4px 4px 8px #C8CAD4, -4px -4px 8px #FFFFFF' }}>
                  {createPatient.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Register & Continue'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* STEP 2: Assign Clinicians */}
        {step === 2 && (
          <form onSubmit={handleAssignClinic} className="space-y-6">
            <h2 className="text-xl font-bold text-[#1E2035]">Assign Clinicians</h2>
            
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#9898B8] uppercase">Primary Doctor</label>
              <select 
                value={assignedDoctorId} 
                onChange={(e) => setAssignedDoctorId(e.target.value)}
                className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50"
              >
                <option value="">Select a Doctor (Optional)</option>
                {doctors?.map((d: any) => (
                  <option key={d.id} value={d.id}>{d.email}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#9898B8] uppercase">Primary Nurse</label>
              <select 
                value={assignedNurseId} 
                onChange={(e) => setAssignedNurseId(e.target.value)}
                className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50"
              >
                <option value="">Select a Nurse (Optional)</option>
                {nurses?.map((n: any) => (
                  <option key={n.id} value={n.id}>{n.email}</option>
                ))}
              </select>
            </div>

            <div className="pt-4 flex justify-between">
              <button type="button" onClick={() => setStep(1)} className="px-6 py-3 text-[#9898B8] font-bold text-sm">Back</button>
              <button type="submit" disabled={updatePatient.isPending} className="px-8 py-3 text-white font-bold text-sm rounded-xl transition-all hover:-translate-y-0.5 active:scale-95 disabled:opacity-50" style={{ background: '#4A90D9', boxShadow: '4px 4px 8px #C8CAD4, -4px -4px 8px #FFFFFF' }}>
                {updatePatient.isPending ? 'Saving...' : 'Continue to Booking'}
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: Initial Booking */}
        {step === 3 && (
          <form onSubmit={handleCreateAppointment} className="space-y-6">
            <h2 className="text-xl font-bold text-[#1E2035]">Initial Booking</h2>
            
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#9898B8] uppercase">Appointment Time *</label>
              <input required type="datetime-local" value={scheduledStart} onChange={e => setScheduledStart(e.target.value)} className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#9898B8] uppercase">Duration (mins) *</label>
                <input required type="number" min="5" max="240" step="5" value={durationMinutes} onChange={e => setDurationMinutes(parseInt(e.target.value))} className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#9898B8] uppercase">Type *</label>
                <select required value={appointmentType} onChange={e => setAppointmentType(e.target.value as any)} className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50">
                  <option value="CONSULTATION">Consultation</option>
                  <option value="PROCEDURE">Procedure</option>
                  <option value="FOLLOW_UP">Follow Up</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#9898B8] uppercase">Chief Complaint</label>
              <textarea value={chiefComplaint} onChange={e => setChiefComplaint(e.target.value)} rows={2} className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none bg-white/50" />
            </div>

            <div className="pt-4 flex justify-between">
              <button type="button" onClick={() => setStep(2)} className="px-6 py-3 text-[#9898B8] font-bold text-sm">Back</button>
              <button type="submit" disabled={createAppointment.isPending} className="px-8 py-3 text-white font-bold text-sm rounded-xl transition-all hover:-translate-y-0.5 active:scale-95 disabled:opacity-50" style={{ background: '#4A90D9', boxShadow: '4px 4px 8px #C8CAD4, -4px -4px 8px #FFFFFF' }}>
                {createAppointment.isPending ? 'Booking...' : 'Book & Continue'}
              </button>
            </div>
          </form>
        )}

        {/* STEP 4: Intake Notes */}
        {step === 4 && selectedPatientId && (
          <div className="space-y-6">
            <h2 className="text-xl font-bold text-[#1E2035]">Initial Intake Note</h2>
            <p className="text-sm text-[#9898B8]">Patient registered and booked successfully. Please enter initial SOAP notes.</p>
            
            <div className="bg-white rounded-xl shadow-sm border border-border p-4">
              <ClinicalRecordForm 
                patientId={selectedPatientId} 
                recordType="SOAP_NOTE"
                appointmentId={createdAppointmentId || undefined}
                onSuccess={() => {
                  setStep(5);
                }}
              />
            </div>

            <div className="pt-4 text-center">
              <button type="button" onClick={() => setStep(5)} className="px-6 py-3 text-[#9898B8] font-bold text-sm hover:text-[#1E2035]">
                Skip Notes & Finish
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: Success Summary */}
        {step === 5 && selectedPatientId && (
          <div className="space-y-6 text-center">
            <CheckCircle className="w-16 h-16 text-[#27AE60] mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-[#1E2035]">Patient Admitted Successfully</h2>
            <p className="text-[#9898B8]">The patient has been registered, assigned, and booked.</p>
            
            <div className="flex flex-col gap-3 justify-center items-center mt-8">
              <button 
                onClick={() => router.push(`/doctor/patients/${selectedPatientId}`)}
                className="px-8 py-3 text-white font-bold text-sm rounded-xl w-64 transition-all hover:-translate-y-0.5 active:scale-95" 
                style={{ background: '#4A90D9', boxShadow: '4px 4px 8px #C8CAD4, -4px -4px 8px #FFFFFF' }}
              >
                View Patient Chart
              </button>
              
              <a 
                href={`/api/patient-card/${selectedPatientId}`}
                target="_blank"
                className="px-8 py-3 font-bold text-sm rounded-xl w-64 transition-all hover:-translate-y-0.5 active:scale-95 flex items-center justify-center gap-2"
                style={{ background: '#EEF0F5', color: '#1E2035', boxShadow: '4px 4px 8px #C8CAD4, -4px -4px 8px #FFFFFF' }}
              >
                Print ID Card
              </a>
              
              <button 
                onClick={() => {
                  setStep(1);
                  setSelectedPatientId(null);
                  setCreatedAppointmentId(null);
                  setSearchQuery('');
                  setNewPatient({ firstName: '', lastName: '', dob: '', gender: 'MALE', phone: '', email: '' });
                }}
                className="px-8 py-3 text-[#9898B8] font-bold text-sm hover:text-[#1E2035]"
              >
                Admit Another Patient
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
