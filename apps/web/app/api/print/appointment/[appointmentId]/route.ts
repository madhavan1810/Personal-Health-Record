import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { tenantStorage } from '@/lib/prisma';
import { auditLog } from '@/lib/audit';
import { formatDateTime } from '@/lib/utils';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ appointmentId: string }> }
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

    const { appointmentId } = await params;

    const appointment = await tenantStorage.run(clinicId, async () => { return prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: true,
        doctor: true,
        clinic: true,
      },
    }); });

    if (!appointment || appointment.clinicId !== clinicId) {
      return new NextResponse('Not Found', { status: 404 });
    }

    await auditLog(prisma, {
      userId,
      clinicId,
      action: 'PRINT_APPOINTMENT_SUMMARY',
      resource: 'Appointment',
      resourceId: appointment.id,
      ipAddress: request.headers.get('x-forwarded-for') || '127.0.0.1',
      userAgent: request.headers.get('user-agent') || 'Unknown',
    });

    // In Next.js 15 route handlers, it's fine to return HTML via NextResponse
    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Appointment Summary - ${appointment.patient.firstName} ${appointment.patient.lastName}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=DM+Mono:wght@400;500&display=swap');
    body {
      font-family: 'DM Sans', sans-serif;
      color: #1E2035;
      background: #EEF0F5;
      margin: 0;
      padding: 40px;
      line-height: 1.6;
    }
    .print-container {
      background: #FFFFFF;
      padding: 40px;
      border-radius: 20px;
      box-shadow: 6px 6px 12px #C8CAD4, -6px -6px 12px #FFFFFF;
      max-width: 800px;
      margin: 0 auto;
    }
    .header {
      display: flex;
      justify-content: space-between;
      border-bottom: 2px solid #EEF0F5;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header-text h1 {
      margin: 0;
      color: #FF6B35;
      font-size: 24px;
    }
    .header-text p {
      margin: 5px 0 0;
      color: #9898B8;
      font-size: 14px;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 30px;
      margin-bottom: 30px;
    }
    .label {
      font-size: 11px;
      text-transform: uppercase;
      font-weight: 700;
      color: #9898B8;
      margin-bottom: 4px;
      letter-spacing: 1px;
    }
    .value {
      font-size: 16px;
      font-weight: 500;
      margin: 0;
    }
    .mono {
      font-family: 'DM Mono', monospace;
    }
    .badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 700;
      background: #F2F4FA;
      color: #4A90D9;
    }
    .qr-container {
      text-align: center;
      margin-top: 40px;
      padding-top: 30px;
      border-top: 2px dashed #EEF0F5;
    }
    .qr-container img {
      width: 150px;
      height: 150px;
      margin-bottom: 10px;
    }
    .footer {
      text-align: center;
      margin-top: 40px;
      font-size: 12px;
      color: #9898B8;
    }
    @media print {
      body {
        background: white;
        padding: 0;
      }
      .print-container {
        box-shadow: none;
        padding: 0;
      }
    }
  </style>
</head>
<body onload="window.print()">
  <div class="print-container">
    <div class="header">
      <div class="header-text">
        <h1>CHR System</h1>
        <p>${appointment.clinic.name}</p>
      </div>
      <div style="text-align: right">
        <p class="label">Appointment ID</p>
        <p class="value mono" style="font-size: 14px">${appointment.id.split('-')[0]}</p>
      </div>
    </div>

    <div class="grid">
      <div>
        <p class="label">Patient Name</p>
        <p class="value">${appointment.patient.firstName} ${appointment.patient.lastName}</p>
      </div>
      <div>
        <p class="label">Date of Birth</p>
        <p class="value">${new Date(appointment.patient.dob).toLocaleDateString()}</p>
      </div>
      <div>
        <p class="label">MRN</p>
        <p class="value mono">${appointment.patient.mrn}</p>
      </div>
      <div>
        <p class="label">Phone</p>
        <p class="value">${appointment.patient.phone || 'N/A'}</p>
      </div>
    </div>

    <div style="margin-bottom: 30px; padding: 20px; background: #F2F4FA; border-radius: 12px;">
      <div class="grid" style="margin-bottom: 0;">
        <div>
          <p class="label">Scheduled Time</p>
          <p class="value" style="color: #4A90D9; font-weight: 700;">${formatDateTime(appointment.scheduledStart)}</p>
        </div>
        <div>
          <p class="label">Doctor</p>
          <p class="value">Dr. ${appointment.doctor.email.split('@')[0]}</p>
        </div>
        <div>
          <p class="label">Type</p>
          <span class="badge">${appointment.type.replace('_', ' ')}</span>
        </div>
      </div>
    </div>

    ${appointment.reason ? `
    <div style="margin-bottom: 30px">
      <p class="label">Chief Complaint</p>
      <p class="value">${appointment.reason}</p>
    </div>
    ` : ''}

    <div class="qr-container">
      <img src="/api/patient-card/${appointment.patientId}?raw=true" alt="Patient QR Code" onerror="this.style.display='none'" />
      <p class="label">Patient QR Code</p>
    </div>

    <div class="footer">
      CONFIDENTIAL — Generated by CHR System on ${new Date().toLocaleString()}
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
    console.error('Error generating print summary:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
