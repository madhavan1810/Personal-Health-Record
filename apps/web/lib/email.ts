import { Resend } from 'resend';
import { env } from './env';

const resendClient = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  if (!resendClient) {
    console.warn('[EMAIL SIMULATION] RESEND_API_KEY is missing. Email skipped.');
    console.warn(`To: ${to} | Subject: ${subject}`);
    return;
  }

  try {
    await resendClient.emails.send({
      from: env.EMAIL_FROM || 'MediSafe CHR <noreply@medisafe-chr.com>',
      to,
      subject,
      html,
    });
  } catch (error) {
    console.error('[EMAIL ERROR]', error);
  }
}
