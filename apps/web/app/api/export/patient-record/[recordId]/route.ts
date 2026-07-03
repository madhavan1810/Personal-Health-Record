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

    // Generate PDF
    const stream = await renderToStream(React.createElement(RecordPDF, { record: { ...record, author: record.doctor }, patient: record.patient, contentObj }) as any);
    
    return new NextResponse(stream as unknown as ReadableStream, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="Record_${record.patient.mrn}_${new Date(record.createdAt).toISOString().split('T')[0]}.pdf"`,
      },
    });
  } catch (error: any) {
    console.error('PDF Export Error:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
