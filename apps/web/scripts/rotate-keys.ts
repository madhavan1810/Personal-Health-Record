import { PrismaClient } from '@chr/db';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

// This script expects OLD_RECORD_ENCRYPTION_KEY and RECORD_ENCRYPTION_KEY in the environment.
// It decrypts with OLD key, and encrypts with NEW key.

const oldKeyBase64 = process.env.OLD_RECORD_ENCRYPTION_KEY;
const newKeyBase64 = process.env.RECORD_ENCRYPTION_KEY;

if (!oldKeyBase64 || !newKeyBase64) {
  console.error("Missing OLD_RECORD_ENCRYPTION_KEY or RECORD_ENCRYPTION_KEY");
  process.exit(1);
}

const oldKey = Buffer.from(oldKeyBase64, 'base64');
const newKey = Buffer.from(newKeyBase64, 'base64');

if (oldKey.length !== 32 || newKey.length !== 32) {
  console.error("Both keys must be 32 bytes when decoded from base64");
  process.exit(1);
}

// Helper functions for AES-256-GCM decoupled from global state
function decryptWithKey(blob: Buffer, key: Buffer): string {
  const iv = Buffer.from(blob.subarray(0, 12));
  const authTag = Buffer.from(blob.subarray(12, 28));
  const ciphertext = Buffer.from(blob.subarray(28));

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString('utf8');
}

function encryptWithKey(plaintext: string, key: Buffer): Buffer {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]);
}

async function main() {
  console.log('Starting AES-256-GCM Key Rotation...');

  // Rotate Medical Records
  const records = await prisma.medicalRecord.findMany();
  console.log(`Found ${records.length} medical records to rotate.`);

  let rotatedCount = 0;
  for (const record of records) {
    try {
      const plaintext = decryptWithKey(record.encryptedContent, oldKey);
      const newEncryptedBlob = encryptWithKey(plaintext, newKey);

      await prisma.medicalRecord.update({
        where: { id: record.id },
        data: { encryptedContent: newEncryptedBlob },
      });
      rotatedCount++;
    } catch (err) {
      console.error(`Failed to rotate record ${record.id}:`, err);
    }
  }

  console.log(`Successfully rotated ${rotatedCount}/${records.length} medical records.`);

  // Rotate User MFA Secrets
  const usersWithMfa = await prisma.user.findMany({ where: { mfaSecret: { not: null } } });
  console.log(`Found ${usersWithMfa.length} MFA secrets to rotate.`);

  let mfaRotatedCount = 0;
  for (const user of usersWithMfa) {
    try {
      if (!user.mfaSecret) continue;
      const plaintext = decryptWithKey(user.mfaSecret, oldKey);
      const newEncryptedBlob = encryptWithKey(plaintext, newKey);

      await prisma.user.update({
        where: { id: user.id },
        data: { mfaSecret: newEncryptedBlob },
      });
      mfaRotatedCount++;
    } catch (err) {
      console.error(`Failed to rotate MFA secret for user ${user.id}:`, err);
    }
  }

  console.log(`Successfully rotated ${mfaRotatedCount}/${usersWithMfa.length} MFA secrets.`);
  console.log('Key rotation complete. It is now safe to discard OLD_RECORD_ENCRYPTION_KEY.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
