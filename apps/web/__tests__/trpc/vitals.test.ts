import { describe, it, expect, vi } from 'vitest';
import { TRPCError } from '@trpc/server';

vi.mock('@/lib/audit', () => ({ auditLog: vi.fn().mockResolvedValue(undefined) }));

import { vitalsRouter } from '../../server/trpc/vitals';

const CLINIC_ID = '11111111-1111-1111-1111-111111111111';
const PATIENT_ID = '44444444-4444-4444-4444-444444444444';
const DOCTOR_ID = '22222222-2222-2222-2222-222222222222';
const NURSE_ID = '33333333-3333-3333-3333-333333333333';

function makeCaller(session: any, dbOverrides: Record<string, any> = {}) {
  const mockDb: any = {
    patient: {
      findUnique: vi.fn().mockResolvedValue({
        id: PATIENT_ID,
        clinicId: CLINIC_ID,
        assignedDoctorId: DOCTOR_ID,
        assignedNurseId: NURSE_ID, // assign to test nurse by default
        deletedAt: null,
      }),
    },
    vitals: {
      create: vi.fn().mockImplementation((args) => Promise.resolve({ id: 'vitals-123', ...args.data })),
      findMany: vi.fn().mockResolvedValue([]),
    },
    vitalThreshold: {
      findMany: vi.fn().mockResolvedValue([
        { id: 't-1', vitalName: 'spo2', minVal: 90, maxVal: null, clinicId: CLINIC_ID },
        { id: 't-2', vitalName: 'heartRate', minVal: null, maxVal: 150, clinicId: CLINIC_ID },
      ]),
      upsert: vi.fn().mockResolvedValue({ id: 't-3' }),
      findManyByClinic: vi.fn().mockResolvedValue([]),
    },
    notification: {
      create: vi.fn().mockResolvedValue({}),
    },
    ...dbOverrides,
  };

  return {
    caller: vitalsRouter.createCaller({
      session,
      db: mockDb as any,
      ip: '127.0.0.1',
      userAgent: 'vitest',
      requestId: 'test-req-vitals',
    } as any),
    mockDb,
  };
}

const validVitalsInput = {
  patientId: PATIENT_ID,
  bpSystolic: 120,
  bpDiastolic: 80,
  heartRate: 72,
  spo2: 98,
  temperatureF: 98.6,
  respiratoryRate: 16,
};

describe('Vitals Router — record', () => {
  it('rejects a role not allowed to record vitals (e.g. PATIENT or LAB_TECH)', async () => {
    const { caller } = makeCaller({ user: { id: 'patient-u', role: 'PATIENT', clinicId: CLINIC_ID } });
    await expect(caller.record(validVitalsInput)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('allows a DOCTOR to record vitals without triggering critical alerts if values are normal', async () => {
    const { caller, mockDb } = makeCaller({ user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    const result = await caller.record(validVitalsInput);
    expect(result.id).toBe('vitals-123');
    expect(result.criticalFlags).toEqual([]);
    expect(mockDb.notification.create).not.toHaveBeenCalled();
  });

  it('allows a NURSE to record vitals and triggers notification alert if critical thresholds are violated', async () => {
    const { caller, mockDb } = makeCaller({ user: { id: NURSE_ID, role: 'NURSE', clinicId: CLINIC_ID } });
    const result = await caller.record({
      ...validVitalsInput,
      spo2: 85, // Critical: under 90
      heartRate: 160, // Critical: over 150
    });
    expect(result.criticalFlags).toContain('SpO2 critically low: 85');
    expect(result.criticalFlags).toContain('HR critically high: 160');
    expect(mockDb.notification.create).toHaveBeenCalled();
  });
});
