import { describe, it, expect, vi } from 'vitest';
import { TRPCError } from '@trpc/server';

vi.mock('@/lib/ai/gemini', () => ({
  analyzeSymptoms: vi.fn().mockResolvedValue({
    differentials: [
      { diagnosis: 'Mock Dx', icd10: 'A00.0', confidence: 80, reasoning: 'mock', urgency: 'ROUTINE', next_steps: [] },
    ],
    red_flags: [],
    suggested_labs: [],
  }),
}));

vi.mock('@/lib/audit', () => ({
  auditLog: vi.fn().mockResolvedValue(undefined),
}));

import { aiRouter } from '../../server/trpc/ai';

const PATIENT_ID = '11111111-1111-1111-1111-111111111111';
const DOCTOR_ID = '22222222-2222-2222-2222-222222222222';
const OTHER_DOCTOR_ID = '33333333-3333-3333-3333-333333333333';
const CLINIC_ID = '44444444-4444-4444-4444-444444444444';

function makeCaller(session: any, patientOverrides: Record<string, unknown> = {}) {
  const mockDb = {
    patient: {
      findUnique: vi.fn().mockResolvedValue({
        id: PATIENT_ID,
        clinicId: CLINIC_ID,
        deletedAt: null,
        assignedDoctorId: DOCTOR_ID,
        assignedNurseId: null,
        firstName: 'Test',
        lastName: 'Patient',
        ...patientOverrides,
      }),
    },
    medicalRecord: {
      create: vi.fn().mockResolvedValue({ id: 'record-1' }),
    },
    notification: {
      create: vi.fn().mockResolvedValue({}),
    },
  };

  return aiRouter.createCaller({
    session,
    db: mockDb as any,
    ip: '127.0.0.1',
    userAgent: 'vitest',
    requestId: 'test-req',
  } as any);
}

describe('AI Clinical Note Router — access control', () => {
  it('rejects roles other than DOCTOR/NURSE', async () => {
    const caller = makeCaller({
      user: { id: 'someone', role: 'RECEPTIONIST', clinicId: CLINIC_ID },
    });

    await expect(
      caller.analyzeClinicalNote({
        patientId: PATIENT_ID,
        clinicalNote: 'A'.repeat(60),
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' } satisfies Partial<TRPCError>);
  });

  it('rejects a doctor who is not assigned to the patient', async () => {
    const caller = makeCaller({
      user: { id: OTHER_DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID },
    });

    await expect(
      caller.analyzeClinicalNote({
        patientId: PATIENT_ID,
        clinicalNote: 'A'.repeat(60),
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('allows the assigned doctor and returns a saved record id', async () => {
    const caller = makeCaller({
      user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID },
    });

    const result = await caller.analyzeClinicalNote({
      patientId: PATIENT_ID,
      clinicalNote: 'A'.repeat(60),
    });

    expect(result.success).toBe(true);
    expect(result.recordId).toBe('record-1');
  });

  it('rejects a patient outside the caller clinic (cross-tenant guard)', async () => {
    const caller = makeCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: 'a-different-clinic' } },
      { clinicId: CLINIC_ID }
    );

    await expect(
      caller.analyzeClinicalNote({
        patientId: PATIENT_ID,
        clinicalNote: 'A'.repeat(60),
      })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
