import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma, tenantStorage } from '@/lib/prisma';
import { auditLog } from '@/lib/audit';
import { decryptRecord } from '@chr/crypto';
import { RecordPDF } from '@chr/pdf';
import { renderToBuffer } from '@react-pdf/renderer';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ recordId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    const { role, clinicId, id: userId } = session.user;
    if (!clinicId) {
      return new NextResponse('Forbidden', { status: 403 });
    }

    const { recordId } = await params;

    const record = await tenantStorage.run(clinicId, async () => {
      return prisma.medicalRecord.findUnique({
        where: { id: recordId },
        include: {
          patient: true,
          doctor: { select: { email: true } },
        },
      });
    });

    if (!record || record.clinicId !== clinicId || record.deletedAt) {
      return new NextResponse('Not Found', { status: 404 });
    }

    // Same ownership rule as getDecryptedContent (assertPatientAccess in _base.ts):
    // PATIENT must own the record, DOCTOR/NURSE must be the assigned clinician.
    // ADMIN/RECEPTIONIST/LAB_TECH are unrestricted within their own clinic, matching
    // every other read path in this app.
    if (role === 'PATIENT' && record.patient.userId !== userId) {
      return new NextResponse('Forbidden', { status: 403 });
    }
    if (role === 'DOCTOR' && record.patient.assignedDoctorId !== userId) {
      return new NextResponse('Forbidden', { status: 403 });
    }
    if (role === 'NURSE' && record.patient.assignedNurseId !== userId) {
      return new NextResponse('Forbidden', { status: 403 });
    }

    let plaintext: string;
    try {
      plaintext = decryptRecord(
        Buffer.from(record.encryptedContent),
        Buffer.from(record.iv),
        Buffer.from(record.authTag)
      );
    } catch {
      return new NextResponse('Decryption failed — record may be corrupted.', { status: 500 });
    }

    let contentObj: unknown;
    try {
      contentObj = JSON.parse(plaintext);
    } catch {
      contentObj = plaintext;
    }

    const pdfBuffer = await renderToBuffer(
      RecordPDF({ record, patient: record.patient, contentObj })
    );

    await auditLog(prisma, {
      userId,
      clinicId,
      action: 'EXPORT',
      resource: 'MedicalRecord.PDF',
      resourceId: record.id,
      ipAddress: request.headers.get('x-forwarded-for') || '127.0.0.1',
      userAgent: request.headers.get('user-agent') || 'Unknown',
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="record-${record.id.slice(0, 8)}.pdf"`,
      },
    });
  } catch (error) {
    console.error('Error generating record PDF:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
