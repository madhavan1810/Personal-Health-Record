import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { tenantStorage } from '@/lib/prisma';
import { auditLog } from '@/lib/audit';
import QRCode from 'qrcode';
import { formatDateTime } from '@/lib/utils';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ patientId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    const { role, clinicId, id: userId } = session.user;
    if (!['DOCTOR', 'ADMIN', 'NURSE', 'RECEPTIONIST'].includes(role)) {
      return new NextResponse('Forbidden', { status: 403 });
    }
    if (!clinicId) {
      return new NextResponse('Forbidden', { status: 403 });
    }

    const { patientId } = await params;

    const patient = await tenantStorage.run(clinicId, async () => { return prisma.patient.findUnique({
      where: { id: patientId },
      include: {
        clinic: true,
      },
    }); });

    if (!patient || patient.clinicId !== clinicId || patient.deletedAt) {
      return new NextResponse('Not Found', { status: 404 });
    }

    // Generate QR Code data URL
    const qrData = `chr:patient:${patient.id}`;
    const qrCodeDataUrl = await QRCode.toDataURL(qrData, {
      errorCorrectionLevel: 'H',
      margin: 1,
      width: 250,
    });
    
    // Check if client just wants the raw image
    const { searchParams } = new URL(request.url);
    if (searchParams.get('raw') === 'true') {
      const base64Data = qrCodeDataUrl.replace(/^data:image\/png;base64,/, "");
      const buffer = Buffer.from(base64Data, 'base64');
      return new NextResponse(buffer, {
        headers: {
          'Content-Type': 'image/png',
          'Content-Length': buffer.length.toString()
        }
      });
    }

    await auditLog(prisma, {
      userId,
      clinicId,
      action: 'PRINT_PATIENT_CARD',
      resource: 'Patient',
      resourceId: patient.id,
      ipAddress: request.headers.get('x-forwarded-for') || '127.0.0.1',
      userAgent: request.headers.get('user-agent') || 'Unknown',
    });

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Patient ID Card - ${patient.firstName} ${patient.lastName}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=DM+Mono:wght@400;500&display=swap');
    body {
      font-family: 'DM Sans', sans-serif;
      color: #1E2035;
      background: #EEF0F5;
      margin: 0;
      padding: 40px;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
    }
    .card-container {
      background: #FFFFFF;
      width: 350px;
      border-radius: 20px;
      box-shadow: 6px 6px 12px #C8CAD4, -6px -6px 12px #FFFFFF;
      overflow: hidden;
      position: relative;
    }
    .card-header {
      background: #FF6B35;
      color: white;
      padding: 20px;
      text-align: center;
    }
    .card-header h2 {
      margin: 0;
      font-size: 18px;
    }
    .card-header p {
      margin: 5px 0 0;
      font-size: 12px;
      opacity: 0.9;
    }
    .card-body {
      padding: 30px 20px;
      text-align: center;
    }
    .patient-name {
      font-size: 24px;
      font-weight: 700;
      margin: 0 0 5px;
    }
    .patient-details {
      color: #9898B8;
      font-size: 14px;
      margin: 0 0 20px;
    }
    .qr-code {
      display: inline-block;
      padding: 10px;
      background: white;
      border: 2px solid #EEF0F5;
      border-radius: 12px;
      margin-bottom: 20px;
    }
    .qr-code img {
      display: block;
      width: 180px;
      height: 180px;
    }
    .patient-id {
      font-family: 'DM Mono', monospace;
      font-size: 16px;
      font-weight: 700;
      color: #4A90D9;
      background: #F2F4FA;
      padding: 8px 16px;
      border-radius: 8px;
      display: inline-block;
      margin: 0;
    }
    .instruction {
      font-size: 12px;
      color: #9898B8;
      margin-top: 30px;
      font-weight: 500;
    }
    @media print {
      body {
        background: white;
        padding: 0;
        display: block;
      }
      .card-container {
        box-shadow: none;
        border: 1px solid #C8CAD4;
        margin: 0;
      }
    }
  </style>
</head>
<body onload="window.print()">
  <div class="card-container">
    <div class="card-header">
      <h2>CHR System Patient Card</h2>
      <p>${patient.clinic.name}</p>
    </div>
    
    <div class="card-body">
      <h3 class="patient-name">${patient.firstName} ${patient.lastName}</h3>
      <p class="patient-details">DOB: ${new Date(patient.dob).toLocaleDateString()} • MRN: ${patient.mrn}</p>
      
      <div class="qr-code">
        <img src="${qrCodeDataUrl}" alt="Patient QR Code" />
      </div>
      
      <div>
        <p style="font-size: 11px; text-transform: uppercase; color: #9898B8; font-weight: 700; margin-bottom: 4px;">Patient ID</p>
        <p class="patient-id">${patient.id.substring(0, 8).toUpperCase()}</p>
      </div>
      
      <p class="instruction">Please present this card at reception</p>
    </div>
  </div>
</body>
</html>
    `;

    return new NextResponse(html, {
      headers: {
        'Content-Type': 'text/html',
      },
    });
  } catch (error) {
    console.error('Error generating patient card:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
