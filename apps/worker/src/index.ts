import express from 'express';
import { PrismaClient } from '@chr/db';
import { renderToStream } from '@react-pdf/renderer';
import React from 'react';
import { RecordPDF } from '@chr/pdf';
import { decryptRecord } from '@chr/crypto';
import { Receiver } from '@upstash/qstash';
import { createClient } from '@supabase/supabase-js';

// Deliberately a raw, unwrapped PrismaClient (not the tenant-isolation-wrapped
// client from apps/web/lib/prisma.ts). This worker runs outside any NextAuth
// session/tRPC context, so there is no AsyncLocalStorage clinicId to key off of.
// All queries below manually scope by the clinicId passed in the QStash payload.
const prisma = new PrismaClient();

const receiver = new Receiver({
  currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY || '',
  nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY || '',
});

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

const app = express();

app.post('/api/qstash/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const signature = req.headers['upstash-signature'];
    if (!signature || typeof signature !== 'string') {
      return res.status(401).json({ error: 'Missing upstash-signature header' });
    }

    const isValid = await receiver.verify({
      signature,
      body: req.body.toString('utf8'),
    });

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid QStash signature' });
    }

    const payload = JSON.parse(req.body.toString('utf8'));
    const { recordId, userId, clinicId } = payload;
    
    console.log(`[Worker] Received PDF export job for record ${recordId} from user ${userId}`);

    // We explicitly bypass the tenant scoped operations here since the worker
    // is running outside of the NextAuth session context. We use the clinicId
    // passed in the payload to manually scope our queries.
    
    const record = await prisma.medicalRecord.findFirst({
      where: { id: recordId, clinicId },
      include: { 
        patient: true,
        doctor: { select: { email: true } }
      }
    });

    if (!record) {
      throw new Error(`Record ${recordId} not found or access denied`);
    }

    const encryptedBlob = Buffer.from(record.encryptedContent);
    const iv = Buffer.from(record.iv);
    const authTag = Buffer.from(record.authTag);
    const plaintext = decryptRecord(encryptedBlob, iv, authTag);

    // Try to parse plaintext as JSON if it's structured, else use as string
    let contentObj;
    try {
      contentObj = JSON.parse(plaintext);
    } catch {
      contentObj = plaintext;
    }

    // renderToStream expects a ReactElement<DocumentProps>; RecordPDF is annotated
    // to return exactly that, but createElement's generic inference doesn't
    // narrow to it automatically. Cast at the call site rather than loosening
    // RecordPDF's own typing.
    const pdfElement = React.createElement(RecordPDF, { record, patient: record.patient, contentObj }) as React.ReactElement<import('@react-pdf/renderer').DocumentProps>;
    const pdfStream = await renderToStream(pdfElement);

    const chunks: Buffer[] = [];
    for await (const chunk of pdfStream) {
      chunks.push(Buffer.from(chunk));
    }
    const pdfBuffer = Buffer.concat(chunks);

    const pathId = crypto.randomUUID();
    const storagePath = `${clinicId}/${record.patient.id}/${pathId}.pdf`;

    const { error: uploadError } = await supabase.storage
      .from('attachments')
      .upload(storagePath, pdfBuffer, {
        contentType: 'application/pdf',
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data: urlData, error: urlError } = await supabase.storage
      .from('attachments')
      .createSignedUrl(storagePath, 60 * 60 * 24 * 7); // 7 days

    if (urlError || !urlData) {
      throw new Error('Failed to generate signed URL');
    }

    await prisma.notification.create({
      data: {
        userId,
        clinicId,
        title: 'PDF Export Complete',
        message: `Your PDF export for record ${record.recordType} is ready.`,
        type: 'SYSTEM',
        link: urlData.signedUrl
      }
    });

    await prisma.auditLog.create({
      data: {
        userId,
        clinicId,
        action: 'EXPORT_RECORD_PDF',
        resource: 'MedicalRecord',
        resourceId: record.id,
        metadata: { storagePath }
      }
    });

    console.log(`[Worker] Completed PDF export job for record ${recordId}`);
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('[Worker] Error processing QStash webhook:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

export default app;

if (process.env.NODE_ENV !== 'test') {
  const PORT = process.env.WORKER_PORT || 3002;
  app.listen(PORT, () => {
    console.log(`[Worker] Background worker listening on port ${PORT}`);
  });
}
