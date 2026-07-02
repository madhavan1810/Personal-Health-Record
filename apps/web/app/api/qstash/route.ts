import { NextResponse } from 'next/server';
import { verifySignatureAppRouter } from '@upstash/qstash/nextjs';
import { getLogger } from '@/lib/logger';

const log = getLogger('qstash-worker');

async function handler(req: Request) {
  try {
    const body = await req.json();
    const queueName = req.headers.get('upstash-forward-queue');

    log.info({ queueName, body }, 'Received background job');

    switch (queueName) {
      case 'ai-jobs':
        // Handle AI tasks
        log.info('Processing AI Job');
        break;
      case 'notify-queue':
        // Handle notifications
        log.info('Processing Notification Job');
        break;
      case 'index-queue':
        // Handle search indexing
        log.info('Processing Index Job');
        break;
      default:
        log.warn({ queueName }, 'Unknown queue name');
        return NextResponse.json({ error: 'Unknown queue' }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    log.error({ error }, 'Error processing background job');
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// QStash automatically verifies the signature of incoming requests to ensure
// they actually came from Upstash. Fallbacks are provided to prevent build crashes
// when Next.js evaluates this module without env vars present.
export const POST = verifySignatureAppRouter(handler, {
  currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY || 'dummy_build_key',
  nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY || 'dummy_build_key',
});
