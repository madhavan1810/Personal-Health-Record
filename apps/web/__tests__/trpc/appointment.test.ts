import { describe, it, expect, vi } from 'vitest';
import { TRPCError } from '@trpc/server';

vi.mock('@/lib/audit', () => ({ auditLog: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }));

import { appointmentRouter } from '../../server/trpc/appointment';

const CLINIC_ID = '11111111-1111-1111-1111-111111111111';
const DOCTOR_ID = '22222222-2222-2222-2222-222222222222';
const OTHER_DOCTOR_ID = '33333333-3333-3333-3333-333333333333';
const PATIENT_ID = '44444444-4444-4444-4444-444444444444';
const PATIENT_USER_ID = '55555555-5555-5555-5555-555555555555';
const APPT_ID = '66666666-6666-6666-6666-666666666666';

function makeCaller(session: any, dbOverrides: Record<string, any> = {}) {
  const mockDb: any = {
    appointment: {
      findFirst: vi.fn().mockResolvedValue(null), // no conflict by default
      findUnique: vi.fn().mockResolvedValue({
        id: APPT_ID,
        clinicId: CLINIC_ID,
        doctorId: DOCTOR_ID,
        status: 'PENDING',
      }),
      create: vi.fn().mockResolvedValue({ id: APPT_ID }),
      update: vi.fn().mockResolvedValue({
        id: APPT_ID,
        status: 'CONFIRMED',
        patient: { userId: PATIENT_USER_ID, mrn: 'MRN-TEST' },
      }),
    },
    patient: {
      findFirst: vi.fn().mockResolvedValue({ id: PATIENT_ID }),
      findUnique: vi.fn().mockResolvedValue({ userId: PATIENT_USER_ID, firstName: 'Test' }),
    },
    notification: {
      create: vi.fn().mockResolvedValue({}),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({ email: 'patient@test.com' }),
    },
    ...dbOverrides,
  };

  return {
    caller: appointmentRouter.createCaller({
      session,
      db: mockDb as any,
      ip: '127.0.0.1',
      userAgent: 'vitest',
      requestId: 'test-req',
    } as any),
    mockDb,
  };
}

const validInput = {
  patientId: PATIENT_ID,
  doctorId: DOCTOR_ID,
  scheduledStart: new Date(Date.now() + 86_400_000).toISOString(), // tomorrow
  appointmentType: 'CONSULTATION' as const,
};

describe('Appointment Router — create', () => {
  it('rejects a role not allowed to book appointments', async () => {
    const { caller } = makeCaller({ user: { id: 'x', role: 'LAB_TECH', clinicId: CLINIC_ID } });
    await expect(caller.create(validInput)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects when the doctor already has a conflicting appointment', async () => {
    const { caller } = makeCaller(
      { user: { id: 'receptionist-1', role: 'RECEPTIONIST', clinicId: CLINIC_ID } },
      { appointment: { findFirst: vi.fn().mockResolvedValue({ id: 'existing-appt' }), create: vi.fn() } }
    );
    await expect(caller.create(validInput)).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('resolves the caller\'s own patient record when a PATIENT books for themself', async () => {
    const { caller, mockDb } = makeCaller({ user: { id: PATIENT_USER_ID, role: 'PATIENT', clinicId: CLINIC_ID } });
    await caller.create(validInput);
    expect(mockDb.patient.findFirst).toHaveBeenCalledWith({
      where: { userId: PATIENT_USER_ID, clinicId: CLINIC_ID },
      select: { id: true },
    });
  });

  it('rejects a PATIENT with no linked patient record', async () => {
    const { caller } = makeCaller(
      { user: { id: PATIENT_USER_ID, role: 'PATIENT', clinicId: CLINIC_ID } },
      { patient: { findFirst: vi.fn().mockResolvedValue(null), findUnique: vi.fn() } }
    );
    await expect(caller.create(validInput)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('creates the appointment on the happy path', async () => {
    const { caller, mockDb } = makeCaller({ user: { id: 'receptionist-1', role: 'RECEPTIONIST', clinicId: CLINIC_ID } });
    await caller.create(validInput);
    expect(mockDb.appointment.create).toHaveBeenCalled();
  });
});

describe('Appointment Router — list', () => {
  it('returns an empty list for a PATIENT with no linked patient record, instead of erroring', async () => {
    const { caller } = makeCaller(
      { user: { id: PATIENT_USER_ID, role: 'PATIENT', clinicId: CLINIC_ID } },
      { patient: { findFirst: vi.fn().mockResolvedValue(null), findUnique: vi.fn() }, appointment: { findMany: vi.fn().mockResolvedValue([]) } }
    );
    const result = await caller.list(undefined);
    expect(result.appointments).toEqual([]);
  });

  it('scopes a DOCTOR to only their own appointments', async () => {
    const { caller, mockDb } = makeCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } },
      { appointment: { findMany: vi.fn().mockResolvedValue([]) } }
    );
    await caller.list(undefined);
    expect(mockDb.appointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ doctorId: DOCTOR_ID }) })
    );
  });

  it('rejects a role with no defined list scope', async () => {
    const { caller } = makeCaller({ user: { id: 'x', role: 'LAB_TECH', clinicId: CLINIC_ID } });
    await expect(caller.list(undefined)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('Appointment Router — updateStatus', () => {
  it('rejects updating an appointment from a different clinic', async () => {
    const { caller } = makeCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: 'a-different-clinic' } },
      { appointment: { findUnique: vi.fn().mockResolvedValue({ id: APPT_ID, clinicId: CLINIC_ID, doctorId: DOCTOR_ID }), update: vi.fn() } }
    );
    await expect(caller.updateStatus({ id: APPT_ID, status: 'CONFIRMED' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rejects a doctor updating a colleague\'s appointment', async () => {
    const { caller } = makeCaller({ user: { id: OTHER_DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    await expect(caller.updateStatus({ id: APPT_ID, status: 'CONFIRMED' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects roles that cannot update appointment status at all', async () => {
    const { caller } = makeCaller({ user: { id: 'x', role: 'LAB_TECH', clinicId: CLINIC_ID } });
    await expect(caller.updateStatus({ id: APPT_ID, status: 'CONFIRMED' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('allows the assigned doctor to update status', async () => {
    const { caller, mockDb } = makeCaller({ user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    const result = await caller.updateStatus({ id: APPT_ID, status: 'CONFIRMED' });
    expect(mockDb.appointment.update).toHaveBeenCalled();
    expect(result.status).toBe('CONFIRMED');
  });
});
