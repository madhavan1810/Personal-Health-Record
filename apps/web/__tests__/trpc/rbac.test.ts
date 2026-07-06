import { describe, it, expect, vi } from 'vitest';
import { TRPCError } from '@trpc/server';

vi.mock('@/lib/audit', () => ({ auditLog: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }));

import { adminRouter } from '@/server/trpc/admin';
import { patientRouter } from '@/server/trpc/patient';

const CLINIC_A = '11111111-1111-1111-1111-111111111111';
const CLINIC_B = '22222222-2222-2222-2222-222222222222';
const ADMIN_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const DOCTOR_ID = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const PATIENT_ID = 'pppppppp-pppp-pppp-pppp-pppppppppppp';

function makeCtx(role: string, clinicId: string | null = CLINIC_A, userId = ADMIN_ID) {
  return {
    session: clinicId ? { user: { id: userId, role, clinicId } } : null,
    db: {
      user: { update: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn() },
      patient: { create: vi.fn(), update: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn() },
      auditLog: { findMany: vi.fn().mockResolvedValue([]), create: vi.fn() },
      notification: { create: vi.fn() },
    } as any,
    ip: '127.0.0.1',
    userAgent: 'vitest',
    requestId: 'test-req',
  } as any;
}

// ── adminRouter RBAC ─────────────────────────────────────────────────────────

describe('adminRouter — RBAC enforcement on real router', () => {
  it('rejects unauthenticated callers from getDashboardStats', async () => {
    const caller = adminRouter.createCaller({ ...makeCtx('ADMIN', null), session: null } as any);
    await expect(caller.getDashboardStats()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('rejects a DOCTOR from getDashboardStats (admin-only)', async () => {
    const ctx = makeCtx('DOCTOR');
    const caller = adminRouter.createCaller(ctx);
    await expect(caller.getDashboardStats()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a DOCTOR from deactivateUser (admin-only)', async () => {
    const caller = adminRouter.createCaller(makeCtx('DOCTOR'));
    await expect(
      caller.deactivateUser({ userId: 'ffffffff-ffff-ffff-ffff-ffffffffffff' })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a NURSE from updateUser (admin-only)', async () => {
    const caller = adminRouter.createCaller(makeCtx('NURSE'));
    await expect(
      caller.updateUser({ userId: 'ffffffff-ffff-ffff-ffff-ffffffffffff', role: 'DOCTOR' })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a user with no clinicId from any admin procedure', async () => {
    const caller = adminRouter.createCaller(makeCtx('ADMIN', null));
    await expect(caller.getDashboardStats()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
});

// ── patientRouter RBAC ───────────────────────────────────────────────────────

describe('patientRouter — RBAC enforcement on real router', () => {
  it('rejects a DOCTOR from creating a patient (admin/receptionist only)', async () => {
    const caller = patientRouter.createCaller(makeCtx('DOCTOR', CLINIC_A, DOCTOR_ID));
    await expect(
      caller.create({
        firstName: 'Test', lastName: 'User', dob: '1990-01-01',
        gender: 'MALE',
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a LAB_TECH from creating a patient', async () => {
    const caller = patientRouter.createCaller(makeCtx('LAB_TECH'));
    await expect(
      caller.create({
        firstName: 'Test', lastName: 'User', dob: '1990-01-01',
        gender: 'MALE',
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a NURSE from soft-deleting a patient (admin only)', async () => {
    const caller = patientRouter.createCaller(makeCtx('NURSE'));
    await expect(
      caller.softDelete({ id: PATIENT_ID })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a RECEPTIONIST from soft-deleting a patient (admin only)', async () => {
    const caller = patientRouter.createCaller(makeCtx('RECEPTIONIST'));
    await expect(
      caller.softDelete({ id: PATIENT_ID })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a DOCTOR from getMyProfile (patient-only procedure)', async () => {
    const caller = patientRouter.createCaller(makeCtx('DOCTOR', CLINIC_A, DOCTOR_ID));
    await expect(caller.getMyProfile()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a LAB_TECH from updating common health info (clinicians only)', async () => {
    const caller = patientRouter.createCaller(makeCtx('LAB_TECH'));
    await expect(
      caller.updateCommonHealthInfo({ patientId: PATIENT_ID })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
