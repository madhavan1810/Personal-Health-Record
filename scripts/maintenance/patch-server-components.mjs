import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const appDir = path.join(__dirname, 'apps/web/app');

function getFiles(dir) {
  const dirents = fs.readdirSync(dir, { withFileTypes: true });
  const files = dirents.map((dirent) => {
    const res = path.resolve(dir, dirent.name);
    return dirent.isDirectory() ? getFiles(res) : res;
  });
  return Array.prototype.concat(...files);
}

const files = getFiles(appDir).filter(f => f.endsWith('.ts') || f.endsWith('.tsx'));

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  if (content.includes('prisma.') && content.match(/prisma\.(patient|notification|user|appointment|prescription|labResult|vitals|medicalRecord|auditLog)\./i)) {
    console.log('Patching', file);
    
    if (!content.includes('tenantStorage')) {
      content = content.replace(/(import { prisma.*? } from '@\/lib\/prisma';)/, "$1\nimport { tenantStorage } from '@/lib/prisma';");
      if (!content.includes('tenantStorage')) {
         content = "import { tenantStorage } from '@/lib/prisma';\n" + content;
      }
    }

    // Wrap the await prisma... calls
    // E.g. await prisma.patient.findMany({...})
    content = content.replace(/(await prisma\.[a-zA-Z]+\.[a-zA-Z]+\(\{[\s\S]*?\})\)/g, (match) => {
      // Don't wrap twice
      if (match.includes('tenantStorage.run')) return match;
      return `await tenantStorage.run(session?.user?.clinicId || "BYPASS_TENANT_ISOLATION", async () => { return ${match}); })`;
    });
    
    // Some calls might be `prisma.patient.count(...)` without await in a Promise.all array
    content = content.replace(/(?<!await )(prisma\.[a-zA-Z]+\.[a-zA-Z]+\(\{[\s\S]*?\})\)/g, (match) => {
      return `tenantStorage.run(session?.user?.clinicId || "BYPASS_TENANT_ISOLATION", async () => { return ${match}); })`;
    });

    fs.writeFileSync(file, content, 'utf8');
  }
}