import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/audit', () => ({ auditLog: vi.fn().mockResolvedValue(undefined) }));

const createSignedUploadUrl = vi.fn().mockResolvedValue({
  data: { signedUrl: 'https://fake.supabase.co/upload', token: 'tok', path: 'fake/path.jpg' },
  error: null,
});
const createSignedUrl = vi.fn().mockResolvedValue({
  data: { signedUrl: 'https://fake.supabase.co/download' },
  error: null,
});

vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: vi.fn(() => ({ createSignedUploadUrl, createSignedUrl })),
    },
  },
}));

import { attachmentRouter } from '../../server/trpc/attachment';

const CLINIC_ID = '11111111-1111-1111-1111-111111111111';
const DOCTOR_ID = '22222222-2222-2222-2222-222222222222';
const OTHER_DOCTOR_ID = '33333333-3333-3333-3333-333333333333';
const PATIENT_ID = '44444444-4444-4444-4444-444444444444';
const ATTACHMENT_ID = '77777777-7777-7777-7777-777777777777';

function makeCaller(session: any, overrides: Record<string, any> = {}) {
  const mockDb: any = {
    patient: {
      findUnique: vi.fn().mockResolvedValue({
        id: PATIENT_ID,
        clinicId: CLINIC_ID,
        deletedAt: null,
        assignedDoctorId: DOCTOR_ID,
        assignedNurseId: null,
      }),
    },
    attachment: {
      create: vi.fn().mockResolvedValue({ id: ATTACHMENT_ID, storagePath: 'fake/path.jpg' }),
      findUnique: vi.fn().mockResolvedValue({
        id: ATTACHMENT_ID,
        clinicId: CLINIC_ID,
        deletedAt: null,
        storagePath: 'fake/path.jpg',
        patient: { assignedDoctorId: DOCTOR_ID, userId: null },
      }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    ...overrides,
  };

  return {
    caller: attachmentRouter.createCaller({
      session,
      db: mockDb as any,
      ip: '127.0.0.1',
      userAgent: 'vitest',
      requestId: 'test-req',
    } as any),
    mockDb,
  };
}

const uploadInput = {
  patientId: PATIENT_ID,
  filename: 'xray.jpg',
  mimeType: 'image/jpeg' as const,
  fileSize: 1024,
};

describe('Attachment Router — getUploadUrl', () => {
  it('rejects roles that cannot upload attachments', async () => {
    const { caller } = makeCaller({ user: { id: 'receptionist-1', role: 'RECEPTIONIST', clinicId: CLINIC_ID } });
    await expect(caller.getUploadUrl(uploadInput)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects a patient from a different clinic', async () => {
    const { caller } = makeCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: 'a-different-clinic' } },
      { patient: { findUnique: vi.fn().mockResolvedValue({ id: PATIENT_ID, clinicId: CLINIC_ID, deletedAt: null }) } }
    );
    await expect(caller.getUploadUrl(uploadInput)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rejects a doctor not assigned to the patient', async () => {
    const { caller } = makeCaller({ user: { id: OTHER_DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    await expect(caller.getUploadUrl(uploadInput)).rejects.toThrow();
  });

  it('surfaces a clear error when Supabase fails to generate a signed URL', async () => {
    createSignedUploadUrl.mockResolvedValueOnce({ data: null, error: new Error('bucket unreachable') });
    const { caller, mockDb } = makeCaller({ user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    await expect(caller.getUploadUrl(uploadInput)).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    expect(mockDb.attachment.create).not.toHaveBeenCalled();
  });

  it('creates the attachment record on the happy path', async () => {
    const { caller, mockDb } = makeCaller({ user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    const result = await caller.getUploadUrl(uploadInput);
    expect(mockDb.attachment.create).toHaveBeenCalled();
    expect(result.uploadUrl).toBe('https://fake.supabase.co/upload');
  });
});

describe('Attachment Router — getDownloadUrl', () => {
  it('rejects a download request for an attachment in a different clinic', async () => {
    const { caller } = makeCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: 'a-different-clinic' } },
      { attachment: { findUnique: vi.fn().mockResolvedValue({ id: ATTACHMENT_ID, clinicId: CLINIC_ID, deletedAt: null, storagePath: 'fake/path.jpg', patient: { assignedDoctorId: DOCTOR_ID, userId: null } }) } }
    );
    await expect(caller.getDownloadUrl({ id: ATTACHMENT_ID })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rejects a soft-deleted attachment', async () => {
    const { caller } = makeCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } },
      { attachment: { findUnique: vi.fn().mockResolvedValue({ id: ATTACHMENT_ID, clinicId: CLINIC_ID, deletedAt: new Date(), storagePath: 'fake/path.jpg', patient: { assignedDoctorId: DOCTOR_ID, userId: null } }) } }
    );
    await expect(caller.getDownloadUrl({ id: ATTACHMENT_ID })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rejects a doctor not assigned to the attachment\'s patient', async () => {
    const { caller } = makeCaller({ user: { id: OTHER_DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    await expect(caller.getDownloadUrl({ id: ATTACHMENT_ID })).rejects.toThrow();
  });

  it('returns a signed URL on the happy path', async () => {
    const { caller } = makeCaller({ user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: CLINIC_ID } });
    const result = await caller.getDownloadUrl({ id: ATTACHMENT_ID });
    expect(result.downloadUrl).toBe('https://fake.supabase.co/download');
  });
});

describe('Attachment Router — listByPatient', () => {
  it('rejects listing attachments for a patient outside the caller\'s clinic', async () => {
    const { caller } = makeCaller(
      { user: { id: DOCTOR_ID, role: 'DOCTOR', clinicId: 'a-different-clinic' } },
      { patient: { findUnique: vi.fn().mockResolvedValue({ id: PATIENT_ID, clinicId: CLINIC_ID }) } }
    );
    await expect(caller.listByPatient({ patientId: PATIENT_ID })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
