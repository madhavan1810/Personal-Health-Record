import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import app from './index';

// We must mock the external dependencies used by the worker
vi.mock('@upstash/qstash', () => {
  return {
    Receiver: vi.fn().mockImplementation(() => ({
      verify: vi.fn().mockImplementation(async ({ signature }) => {
        return signature === 'valid-signature';
      }),
    })),
  };
});

vi.mock('@chr/db', () => {
  return {
    PrismaClient: vi.fn().mockImplementation(() => ({
      medicalRecord: {
        findFirst: vi.fn().mockImplementation(async ({ where }) => {
          if (where.id === 'record-123') {
            return {
              id: 'record-123',
              clinicId: 'clinic-1',
              recordType: 'SOAP_NOTE',
              encryptedContent: Buffer.from('encrypted'),
              iv: Buffer.from('iv'),
              authTag: Buffer.from('auth'),
              patient: { id: 'pat-1', firstName: 'John' },
              doctor: { email: 'doc@clinic.com' }
            };
          }
          return null;
        }),
      },
      notification: {
        create: vi.fn().mockResolvedValue({ id: 'notif-1' }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
      }
    })),
  };
});

vi.mock('@chr/crypto', () => ({
  decryptRecord: vi.fn().mockReturnValue(JSON.stringify({ subjective: 'dizzy' })),
}));

vi.mock('@react-pdf/renderer', () => ({
  renderToStream: vi.fn().mockResolvedValue({
    [Symbol.asyncIterator]: async function* () {
      yield Buffer.from('pdf-content');
    }
  }),
}));

vi.mock('@chr/pdf', () => ({
  RecordPDF: () => null,
}));

vi.mock('@supabase/supabase-js', () => {
  const upload = vi.fn().mockResolvedValue({ error: null });
  const createSignedUrl = vi.fn().mockResolvedValue({ 
    data: { signedUrl: 'https://supabase.com/signed-url' }, 
    error: null 
  });
  
  return {
    createClient: vi.fn().mockReturnValue({
      storage: {
        from: vi.fn().mockReturnValue({
          upload,
          createSignedUrl
        })
      }
    })
  };
});

describe('Worker QStash Webhook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should reject requests without a signature', async () => {
    const res = await request(app)
      .post('/api/qstash/webhook')
      .send({ recordId: 'record-123', userId: 'user-1', clinicId: 'clinic-1' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Missing upstash-signature header');
  });

  it('should reject requests with an invalid signature', async () => {
    const res = await request(app)
      .post('/api/qstash/webhook')
      .set('upstash-signature', 'invalid-signature')
      .send({ recordId: 'record-123', userId: 'user-1', clinicId: 'clinic-1' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid QStash signature');
  });

  it('should process a valid job and return success', async () => {
    const res = await request(app)
      .post('/api/qstash/webhook')
      .set('upstash-signature', 'valid-signature')
      .send({ recordId: 'record-123', userId: 'user-1', clinicId: 'clinic-1' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('should return 500 if the record is not found', async () => {
    const res = await request(app)
      .post('/api/qstash/webhook')
      .set('upstash-signature', 'valid-signature')
      .send({ recordId: 'unknown-record', userId: 'user-1', clinicId: 'clinic-1' });

    // Since the worker throws an error when record is not found
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Internal Server Error');
  });
});
