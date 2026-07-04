import fs from 'fs';
import path from 'path';

const files = [
  'apps/web/app/(dashboard)/admin/audit/page.tsx',
  'apps/web/app/(dashboard)/admin/page.tsx',
  'apps/web/app/(dashboard)/admin/patients/page.tsx',
  'apps/web/app/(dashboard)/admin/users/page.tsx',
  'apps/web/app/(dashboard)/doctor/patients/page.tsx',
  'apps/web/app/(dashboard)/doctor/patients/[id]/page.tsx',
  'apps/web/app/(dashboard)/doctor/patients/[id]/records/[recordId]/page.tsx',
  'apps/web/app/(dashboard)/lab/orders/page.tsx',
  'apps/web/app/(dashboard)/lab/orders/[id]/page.tsx',
  'apps/web/app/(dashboard)/layout.tsx',
  'apps/web/app/(dashboard)/nurse/patients/page.tsx',
  'apps/web/app/(dashboard)/patient/appointments/page.tsx',
  'apps/web/app/(dashboard)/receptionist/patients/page.tsx',
  'apps/web/app/api/patient-card/[patientId]/route.ts',
  'apps/web/app/api/print/appointment/[appointmentId]/route.ts'
];

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  if (!content.includes('tenantStorage')) {
    content = content.replace(/(import { prisma.*? } from '@\/lib\/prisma';)/, "$1\nimport { tenantStorage } from '@/lib/prisma';");
    if (!content.includes('tenantStorage')) {
       content = "import { tenantStorage } from '@/lib/prisma';\n" + content;
    }
  }

  // Find all prisma calls
  const regex = /prisma\.(patient|notification|user|appointment|prescription|labResult|vitals|medicalRecord|auditLog)\.[a-zA-Z]+\(/gi;
  let match;
  let matches = [];
  while ((match = regex.exec(content)) !== null) {
    matches.push({ index: match.index, text: match[0] });
  }

  // Process from end to start to not mess up indices
  for (let i = matches.length - 1; i >= 0; i--) {
    const { index, text } = matches[i];
    // Check if it's already wrapped (basic check)
    const beforeStr = content.substring(Math.max(0, index - 20), index);
    if (beforeStr.includes('tenantStorage.run') || beforeStr.includes('=> prisma')) continue;

    let openParens = 0;
    let endIndex = -1;
    let started = false;
    for (let j = index + text.length - 1; j < content.length; j++) {
      if (content[j] === '(') {
        openParens++;
        started = true;
      } else if (content[j] === ')') {
        openParens--;
        if (started && openParens === 0) {
          endIndex = j;
          break;
        }
      }
    }

    if (endIndex !== -1) {
      const wrapStart = `tenantStorage.run(session?.user?.clinicId || "BYPASS_TENANT_ISOLATION", async () => { return `;
      const wrapEnd = `; })`;
      
      // If there's an 'await ' before prisma, we keep it outside tenantStorage.run, wait no, we should put await outside.
      // E.g. await prisma... -> await tenantStorage.run(..., async () => { return prisma... })
      // Let's find if there is an await
      let isAwait = false;
      let startRepl = index;
      if (content.substring(index - 6, index) === 'await ') {
        isAwait = true;
        startRepl = index - 6;
      }

      const prefix = isAwait ? 'await ' : '';
      const wrapped = prefix + wrapStart + content.substring(index, endIndex + 1) + wrapEnd;
      content = content.substring(0, startRepl) + wrapped + content.substring(endIndex + 1);
    }
  }

  fs.writeFileSync(file, content, 'utf8');
  console.log('Patched', file);
}