'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { RadialBarChart, RadialBar, PolarAngleAxis, ResponsiveContainer } from 'recharts';
import { Edit2, Save, X, Activity, Droplet, ShieldAlert, HeartPulse, UserCircle } from 'lucide-react';
import { trpc } from '@/lib/trpc/client';
import { useSession } from 'next-auth/react';

const formSchema = z.object({
  bloodType: z.string().optional().nullable(),
  allergies: z.string(), // We'll handle conversion to array locally
  chronicConditions: z.string(),
  familyHistory: z.string().optional().nullable(),
  baselineRisk: z.enum(['LOW', 'MODERATE', 'HIGH', 'SEVERE']).optional().nullable(),
});

type FormValues = z.infer<typeof formSchema>;

export default function PatientCommonHealthHeader({ patientId }: { patientId: string }) {
  const { data: session } = useSession();
  const isClinician = ['ADMIN', 'DOCTOR', 'NURSE'].includes(session?.user?.role ?? '');
  
  const [isEditing, setIsEditing] = useState(false);
  
  const utils = trpc.useUtils();
  const { data: healthInfo, isLoading } = trpc.patients.getCommonHealthInfo.useQuery({ patientId });
  
  const updateMutation = trpc.patients.updateCommonHealthInfo.useMutation({
    onSuccess: () => {
      setIsEditing(false);
      utils.patients.getCommonHealthInfo.invalidate({ patientId });
    },
  });

  const { register, handleSubmit, reset } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
  });

  // Reset form when healthInfo loads or edit toggles
  React.useEffect(() => {
    if (healthInfo) {
      // Cast to explicit interface to handle potentially stale Prisma generated types
      interface HealthInfoData {
        bloodType?: string | null;
        allergies?: string[];
        chronicConditions?: string[];
        familyHistory?: string | null;
        baselineRisk?: string | null;
      }
      const info = healthInfo as unknown as HealthInfoData;
      reset({
        bloodType: info.bloodType,
        allergies: info.allergies?.join(', ') || '',
        chronicConditions: info.chronicConditions?.join(', ') || '',
        familyHistory: info.familyHistory,
        baselineRisk: info.baselineRisk as any,
      });
    }
  }, [healthInfo, reset, isEditing]);

  if (isLoading || !healthInfo) {
    return <div className="h-48 w-full animate-pulse bg-[#EEF0F5] rounded-3xl shadow-[6px_6px_12px_#C8CAD4,-6px_-6px_12px_#FFFFFF]" />;
  }

  const onSubmit = (data: FormValues) => {
    updateMutation.mutate({
      patientId,
      bloodType: data.bloodType,
      familyHistory: data.familyHistory,
      baselineRisk: data.baselineRisk,
      allergies: data.allergies.split(',').map((s) => s.trim()).filter(Boolean),
      chronicConditions: data.chronicConditions.split(',').map((s) => s.trim()).filter(Boolean),
    });
  };

  const getRiskData = (risk: string | null) => {
    const map: Record<string, { val: number; fill: string }> = {
      LOW: { val: 25, fill: '#10b981' },
      MODERATE: { val: 50, fill: '#f59e0b' },
      HIGH: { val: 75, fill: '#f97316' },
      SEVERE: { val: 100, fill: '#ef4444' },
    };
    const current = map[risk || 'LOW'] || { val: 0, fill: '#94a3b8' };
    return [{ name: 'Risk', value: current.val, fill: current.fill }];
  };

  return (
    <div className="bg-[#EEF0F5] p-6 rounded-3xl shadow-[6px_6px_12px_#C8CAD4,-6px_-6px_12px_#FFFFFF] mb-8 relative">
      {isClinician && (
        <div className="absolute top-6 right-6">
          {!isEditing ? (
            <button
              onClick={() => setIsEditing(true)}
              className="flex items-center gap-2 px-4 py-2 text-[#FF6B35] font-semibold bg-[#EEF0F5] rounded-xl shadow-[4px_4px_8px_#C8CAD4,-4px_-4px_8px_#FFFFFF] active:shadow-[inset_4px_4px_8px_#C8CAD4,inset_-4px_-4px_8px_#FFFFFF] transition-all"
            >
              <Edit2 size={16} /> Edit
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                onClick={() => setIsEditing(false)}
                className="flex items-center gap-2 px-4 py-2 text-gray-500 font-semibold bg-[#EEF0F5] rounded-xl shadow-[4px_4px_8px_#C8CAD4,-4px_-4px_8px_#FFFFFF] active:shadow-[inset_4px_4px_8px_#C8CAD4,inset_-4px_-4px_8px_#FFFFFF] transition-all"
              >
                <X size={16} /> Cancel
              </button>
              <button
                onClick={handleSubmit(onSubmit)}
                disabled={updateMutation.isPending}
                className="flex items-center gap-2 px-4 py-2 text-emerald-600 font-semibold bg-[#EEF0F5] rounded-xl shadow-[4px_4px_8px_#C8CAD4,-4px_-4px_8px_#FFFFFF] active:shadow-[inset_4px_4px_8px_#C8CAD4,inset_-4px_-4px_8px_#FFFFFF] transition-all"
              >
                <Save size={16} /> Save
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col md:flex-row items-center gap-8">
        {/* Radial Risk Gauge */}
        <div className="w-40 h-40 relative flex-shrink-0 bg-[#EEF0F5] rounded-full shadow-[inset_6px_6px_12px_#C8CAD4,inset_-6px_-6px_12px_#FFFFFF] flex items-center justify-center p-4">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart cx="50%" cy="50%" innerRadius="80%" outerRadius="100%" barSize={10} data={getRiskData(healthInfo.baselineRisk)}>
              <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
              <RadialBar background dataKey="value" cornerRadius={10} />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="absolute flex flex-col items-center justify-center">
            <Activity size={24} className="text-gray-400 mb-1" />
            <span className="text-xs font-bold text-gray-600">{healthInfo.baselineRisk || 'UNRATED'}</span>
          </div>
        </div>

        {/* Info Grid */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
          <InfoCard icon={<Droplet size={18} className="text-blue-500" />} title="Blood Type">
            {isEditing ? (
              <input {...register('bloodType')} className="w-full bg-transparent outline-none text-gray-700" placeholder="e.g. O+" />
            ) : (
              <span className="text-gray-700 font-bold">{healthInfo.bloodType || 'Unknown'}</span>
            )}
          </InfoCard>
          
          <InfoCard icon={<ShieldAlert size={18} className="text-red-500" />} title="Allergies">
            {isEditing ? (
              <input {...register('allergies')} className="w-full bg-transparent outline-none text-gray-700" placeholder="Comma separated" />
            ) : (
              <div className="flex flex-wrap gap-2">
                {((healthInfo as any).allergies || [])?.length ? ((healthInfo as any).allergies as string[]).map((a, i) => (
                  <span key={i} className="px-2 py-1 text-xs font-semibold text-red-600 bg-red-100 rounded-full">{a}</span>
                )) : <span className="text-gray-400 italic">No known allergies</span>}
              </div>
            )}
          </InfoCard>

          <InfoCard icon={<HeartPulse size={18} className="text-purple-500" />} title="Chronic Conditions">
            {isEditing ? (
              <input {...register('chronicConditions')} className="w-full bg-transparent outline-none text-gray-700" placeholder="Comma separated" />
            ) : (
              <div className="flex flex-wrap gap-2">
                {((healthInfo as any).chronicConditions || [])?.length ? ((healthInfo as any).chronicConditions as string[]).map((c, i) => (
                  <span key={i} className="px-2 py-1 text-xs font-semibold text-purple-600 bg-purple-100 rounded-full">{c}</span>
                )) : <span className="text-gray-400 italic">None reported</span>}
              </div>
            )}
          </InfoCard>

          <InfoCard icon={<UserCircle size={18} className="text-teal-500" />} title="Family History">
            {isEditing ? (
              <input {...register('familyHistory')} className="w-full bg-transparent outline-none text-gray-700" placeholder="Brief history" />
            ) : (
              <span className="text-gray-700">{healthInfo.familyHistory || 'No significant history'}</span>
            )}
          </InfoCard>

          {isEditing && (
            <InfoCard icon={<Activity size={18} className="text-[#FF6B35]" />} title="Baseline Risk">
              <select {...register('baselineRisk')} className="w-full bg-transparent outline-none text-gray-700">
                <option value="">Select Risk</option>
                <option value="LOW">LOW</option>
                <option value="MODERATE">MODERATE</option>
                <option value="HIGH">HIGH</option>
                <option value="SEVERE">SEVERE</option>
              </select>
            </InfoCard>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-[#EEF0F5] p-4 rounded-2xl shadow-[inset_4px_4px_8px_#C8CAD4,inset_-4px_-4px_8px_#FFFFFF] flex items-start gap-4">
      <div className="mt-1 p-2 bg-[#EEF0F5] rounded-full shadow-[2px_2px_4px_#C8CAD4,-2px_-2px_4px_#FFFFFF]">
        {icon}
      </div>
      <div className="flex-1">
        <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">{title}</h4>
        <div className="min-h-[24px] flex items-center">
          {children}
        </div>
      </div>
    </div>
  );
}
