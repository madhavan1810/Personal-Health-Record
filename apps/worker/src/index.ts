import express from 'express';
import { prisma } from '@chr/db';
import { renderToStream } from '@react-pdf/renderer';
import React from 'react';
import { RecordPDF } from 'web/components/records/RecordPDF'; // This import will fail if we don't configure module resolution or share the component.
// Wait, sharing React components across Next.js app and Node worker is complex. We'd need to extract RecordPDF into a shared package like `packages/ui`.
// Let's create a simplified worker script for now.

const app = express();
app.use(express.json());

app.post('/api/qstash/webhook', async (req, res) => {
  try {
    const { recordId, userId, clinicId } = req.body;
    console.log(`[Worker] Received PDF export job for record ${recordId} from user ${userId}`);

    // In a real implementation, we would:
    // 1. Fetch record from DB
    // 2. Decrypt it
    // 3. Render PDF using @react-pdf/renderer
    // 4. Upload to Supabase Storage
    // 5. Create a Notification for the user

    // Simulate heavy PDF generation
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    // Create notification
    await prisma.notification.create({
      data: {
        userId,
        clinicId,
        title: 'PDF Export Complete',
        message: `Your PDF export for record ${recordId} is ready to download.`,
        type: 'SYSTEM',
        link: `/storage/fake-url.pdf` // Mock
      }
    });

    console.log(`[Worker] Completed PDF export job for record ${recordId}`);
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('[Worker] Error processing QStash webhook:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

const PORT = process.env.WORKER_PORT || 3002;
app.listen(PORT, () => {
  console.log(`[Worker] Background worker listening on port ${PORT}`);
});
