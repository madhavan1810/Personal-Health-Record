import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { decryptRecord, unpackEncryptedBlob } from '@/lib/crypto';
import { auditLog } from '@/lib/audit';
import { renderToStream } from '@react-pdf/renderer';
import React from 'react';
import { RecordPDF } from '@/components/records/RecordPDF';

export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ recordId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    const { recordId } = await params;
    const { role, id: userId, clinicId } = session.user;

    if (!['ADMIN', 'DOCTOR', 'NURSE'].includes(role)) {
      return new NextResponse('Forbidden', { status: 403 });
    }

    const record = await prisma.medicalRecord.findUnique({
      where: { id: recordId },
      include: {
        patient: { select: { id: true, firstName: true, lastName: true, mrn: true, assignedDoctorId: true, assignedNurseId: true } },
        doctor: { select: { id: true, email: true } },
      }
    });

    if (!record || record.clinicId !== clinicId) {
      return new NextResponse('Not Found', { status: 404 });
    }

    // RBAC
    if (role === 'DOCTOR' && record.patient.assignedDoctorId !== userId && record.doctorId !== userId) {
      return new NextResponse('Forbidden: Patient not assigned to you', { status: 403 });
    }
    if (role === 'NURSE' && record.patient.assignedNurseId !== userId && record.doctorId !== userId) {
      return new NextResponse('Forbidden: Patient not assigned to you', { status: 403 });
    }

    // Decrypt content
    const blobBuffer = Buffer.from(record.encryptedContent);
    const encryptedBlob = unpackEncryptedBlob(blobBuffer);
    const decryptedJson = decryptRecord(encryptedBlob.ciphertext, encryptedBlob.iv, encryptedBlob.authTag);
    
    let contentObj;
    try {
      contentObj = JSON.parse(decryptedJson);
    } catch {
      contentObj = decryptedJson; // Legacy plain text
    }

    // Audit Log
    await auditLog(prisma as any, {
      userId,
      clinicId,
      action: 'EXPORT' as any,
      resource: 'MedicalRecord.PDF',
      resourceId: record.id,
      ipAddress: req.headers.get('x-forwarded-for') || 'unknown',
      userAgent: req.headers.get('user-agent') || 'unknown',
      requestId: crypto.randomUUID(),
    });

    // Instead of rendering the PDF synchronously (which blocks the event loop),
    // we offload it to the isolated background worker via QStash.
    // Ensure you have UPSTASH_QSTASH_URL and UPSTASH_QSTASH_TOKEN env variables.
    
    const qstashUrl = process.env.UPSTASH_QSTASH_URL || 'https://qstash.upstash.io/v2/publish/';
    const workerUrl = process.env.WORKER_WEBHOOK_URL || 'http://localhost:3002/api/qstash/webhook';
    
    try {
      if (process.env.UPSTASH_QSTASH_TOKEN) {
        await fetch(`${qstashUrl}${workerUrl}`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.UPSTASH_QSTASH_TOKEN}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            recordId: record.id,
            userId,
            clinicId
          })
        });
      } else {
        // Fallback for local dev without QStash
        fetch(workerUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recordId: record.id, userId, clinicId })
        }).catch(err => console.error('Local worker failed:', err));
      }
    } catch (e) {
      console.error('Failed to dispatch QStash job', e);
    }
    
    return NextResponse.json(
      { message: 'PDF export job queued successfully. You will receive a notification when it is ready.' },
      { status: 202 }
    );
  } catch (error: any) {
    console.error('PDF Export Error:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
