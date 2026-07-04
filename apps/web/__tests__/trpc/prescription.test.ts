import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/audit', () => ({ auditLog: vi.fn().mockResolvedValue(undefined) }));

import { prescriptionRouter } from '../../server/trpc/prescription';

const CLINIC_ID = '11111111-1111-1111-1111-111111111111';
const DOCTOR_ID = '22222222-2222-2222-2222-222222222222';
const OTHER_DOCTOR_ID = '33333333-3333-3333-3333-333333333333';
const PATIENT_ID = '44444444-4444-4444-4444-444444444444';
const PRESCRIPTION_ID = '88888888-8888-8888-8888-888888888888';

function makeCaller(session: any, patientOverrides: Record<string, unknown> = {}) {
  const mockDb: any = {
    patient: {
      findUnique: vi.fn().mockResolvedValue({
        id: PATIENT_ID,
        clinicId: CLINIC_ID,
        deletedAt: null,
        assignedDoctorId: DOCTOR_ID,
        assignedNurseId: null,
        mrn: 'MRN-TEST',
        allergies: ['penicillin'],
        ...patientOverrides,
      }),
    },
    prescription: {
      create: vi.fn().mockResolvedValue({ id: 'rx-1' }),
    },
    notification: {
      create: vi.fn().mockResolvedValue({}),
    },
  };

  return {
    caller: prescriptionRouter.createCaller({
      session,
      db: mockDb as any,
      ip: '127.0.0.1',
      userAgent: 'vitest',
      requestId: 'test-req',
    } as any),
    mockDb,
  };
}

const baseInput = {
  patientId: PATIENT_ID,
  medicationName: 'Ibuprofen',
  dosage: '400',
  unit: 'mg',
  frequency: 'twice daily',
  durationDays: 7,
  diagnosis: 'Tension headache',
};

describe('Prescription Router — access control', () => {
  it('rejects non-doctor roles outright', async () => {
    const { caller } = makeCaller({ user: { id: 'nurse-1', role: 'NURSE', clinicId: CLINIC_ID } });
    await expect(caller.create(baseInput)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a patient outside the caller\'s clinic', async () => {
    const { caller } = makeCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: 'a-different-clinic' } },
      { clinicId: CLINIC_ID }
    );
    await expect(caller.create(baseInput)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rejects a doctor not assigned to the patient', async () => {
    const { caller } = makeCaller({ user: { id: OTHER_DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    await expect(caller.create(baseInput)).rejects.toThrow();
  });
});

describe('Prescription Router — updateStatus', () => {
  function makeStatusCaller(session: any, prescriptionOverrides: Record<string, unknown> = {}) {
    const mockDb: any = {
      prescription: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'rx-1',
          clinicId: CLINIC_ID,
          doctorId: DOCTOR_ID,
          isActive: true,
          ...prescriptionOverrides,
        }),
        update: vi.fn().mockResolvedValue({ id: 'rx-1', isActive: false, discontinuedAt: new Date() }),
      },
    };
    return {
      caller: prescriptionRouter.createCaller({
        session, db: mockDb as any, ip: '127.0.0.1', userAgent: 'vitest', requestId: 'test-req',
      } as any),
      mockDb,
    };
  }

  it('rejects roles that cannot change prescription status', async () => {
    const { caller } = makeStatusCaller({ user: { id: 'nurse-1', role: 'NURSE', clinicId: CLINIC_ID } });
    await expect(caller.updateStatus({ id: PRESCRIPTION_ID, status: 'CANCELLED' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a doctor cancelling a colleague\'s prescription', async () => {
    const { caller } = makeStatusCaller({ user: { id: OTHER_DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    await expect(caller.updateStatus({ id: PRESCRIPTION_ID, status: 'CANCELLED' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a prescription from a different clinic', async () => {
    const { caller } = makeStatusCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: 'a-different-clinic' } },
      { clinicId: CLINIC_ID }
    );
    await expect(caller.updateStatus({ id: PRESCRIPTION_ID, status: 'CANCELLED' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('allows the prescribing doctor to cancel it', async () => {
    const { caller, mockDb } = makeStatusCaller({ user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    await caller.updateStatus({ id: PRESCRIPTION_ID, status: 'CANCELLED' });
    expect(mockDb.prescription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ isActive: false, discontinuedById: DOCTOR_ID }),
      })
    );
  });

  it('allows an ADMIN to cancel any doctor\'s prescription', async () => {
    const { caller, mockDb } = makeStatusCaller({ user: { id: 'admin-1', role: 'ADMIN', clinicId: CLINIC_ID } });
    await caller.updateStatus({ id: PRESCRIPTION_ID, status: 'CANCELLED' });
    expect(mockDb.prescription.update).toHaveBeenCalled();
  });
});

describe('Prescription Router — allergy safety check', () => {
  it('blocks a prescription that matches a known allergy and notifies the doctor', async () => {
    const { caller, mockDb } = makeCaller({ user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });

    await expect(
      caller.create({ ...baseInput, medicationName: 'Penicillin' })
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });

    expect(mockDb.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'ALLERGY_CONFLICT_BLOCKED',
        }),
      })
    );
    expect(mockDb.prescription.create).not.toHaveBeenCalled();
  });

  it('matches allergies case-insensitively and as a substring of the medication name', async () => {
    const { caller } = makeCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } },
      { allergies: ['Penicillin'] }
    );
    await expect(
      caller.create({ ...baseInput, medicationName: 'amoxicillin-penicillin-combo' })
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
  });

  it('allows a prescription with no allergy conflict', async () => {
    const { caller, mockDb } = makeCaller({ user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    const result = await caller.create(baseInput);
    expect(mockDb.prescription.create).toHaveBeenCalled();
    expect(result.id).toBe('rx-1');
  });

  it('does not block when the patient has no recorded allergies', async () => {
    const { caller, mockDb } = makeCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } },
      { allergies: [] }
    );
    await caller.create({ ...baseInput, medicationName: 'Penicillin' });
    expect(mockDb.prescription.create).toHaveBeenCalled();
  });
});
