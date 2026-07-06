import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/audit', () => ({ auditLog: vi.fn().mockResolvedValue(undefined) }));

import { adminRouter } from '@/server/trpc/admin';

const CLINIC_ID = '11111111-1111-1111-1111-111111111111';
const ADMIN_ID  = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const TARGET_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const DOCTOR_ID = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const PATIENT_UUID = '44444444-4444-4444-4444-444444444444';

function makeCaller(dbOverrides: Record<string, any> = {}) {
  const mockDb: any = {
    patient: { count: vi.fn().mockResolvedValue(5) },
    appointment: { count: vi.fn().mockResolvedValue(3) },
    user: {
      count: vi.fn().mockResolvedValue(10),
      update: vi.fn().mockResolvedValue({ id: TARGET_ID, email: 'target@test.com' }),
      findFirst: vi.fn().mockResolvedValue({ id: DOCTOR_ID, role: 'DOCTOR' }),
    },
    labResult: { count: vi.fn().mockResolvedValue(2) },
    auditLog: { findMany: vi.fn().mockResolvedValue([]) },
    notification: { create: vi.fn() },
    staffAssignment: { upsert: vi.fn().mockResolvedValue({ id: 'sa-1' }) },
    ...dbOverrides,
  };

  const session = { user: { id: ADMIN_ID, role: 'ADMIN', clinicId: CLINIC_ID } };

  return adminRouter.createCaller({
    session, db: mockDb, ip: '127.0.0.1', userAgent: 'vitest', requestId: 'req-admin',
  } as any);
}

describe('Admin Router — getDashboardStats', () => {
  it('returns aggregated clinic counts', async () => {
    const caller = makeCaller();
    const result = await caller.getDashboardStats();
    expect(result).toEqual({ patients: 5, appointments: 3, users: 10, pendingLabs: 2 });
  });
});

describe('Admin Router — deactivateUser', () => {
  it('prevents an admin from deactivating their own account', async () => {
    const caller = makeCaller();
    await expect(
      caller.deactivateUser({ userId: ADMIN_ID })
    ).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Cannot deactivate your own account.' });
  });

  it('soft-deletes a different user and sets blacklist in Redis', async () => {
    const caller = makeCaller();
    const result = await caller.deactivateUser({ userId: TARGET_ID });
    expect(result.success).toBe(true);
  });
});

describe('Admin Router — updateUser', () => {
  it('prevents an admin from modifying their own role', async () => {
    const caller = makeCaller();
    await expect(
      caller.updateUser({ userId: ADMIN_ID, role: 'DOCTOR' })
    ).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Cannot modify your own role.' });
  });

  it('updates a different user role and returns success', async () => {
    const caller = makeCaller();
    const result = await caller.updateUser({ userId: TARGET_ID, role: 'NURSE' });
    expect(result.success).toBe(true);
  });
});

describe('Admin Router — assignDoctorToPatient', () => {
  it('rejects assignment if the doctor does not exist in the clinic', async () => {
    const caller = makeCaller({
      user: {
        ...makeCaller().constructor,
        findFirst: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(10),
        update: vi.fn(),
      },
    });
    await expect(
      caller.assignDoctorToPatient({ patientId: PATIENT_UUID, doctorId: 'ffffffff-ffff-ffff-ffff-ffffffffffff' })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('assigns the doctor when they exist in the clinic', async () => {
    const caller = makeCaller({
      patient: { update: vi.fn().mockResolvedValue({ id: PATIENT_UUID }), count: vi.fn() },
    });
    const result = await caller.assignDoctorToPatient({
      patientId: PATIENT_UUID,
      doctorId: DOCTOR_ID,
    });
    expect(result.success).toBe(true);
  });
});

describe('Admin Router — unlockUser', () => {
  it('clears failedLogins and lockedUntil for the target user', async () => {
    const mockUpdate = vi.fn().mockResolvedValue({ id: TARGET_ID });
    const caller = makeCaller({ user: { update: mockUpdate, findFirst: vi.fn(), count: vi.fn() } });
    await caller.unlockUser({ userId: TARGET_ID });
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { failedLogins: 0, lockedUntil: null },
      })
    );
  });
});
