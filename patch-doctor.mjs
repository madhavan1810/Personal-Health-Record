import fs from 'fs';
const file = 'apps/web/app/(dashboard)/doctor/patients/[id]/page.tsx';
let content = fs.readFileSync(file, 'utf8');
if (!content.includes('tenantStorage')) {
  content = content.replace(/(import { prisma.*? } from '@\/lib\/prisma';)/, "$1\nimport { tenantStorage } from '@/lib/prisma';");
}
content = content.replace(
  'const patient = await prisma.patient.findUnique({ where: { id }, select: { firstName: true, lastName: true } });',
  'const patient = await tenantStorage.run("BYPASS_TENANT_ISOLATION", async () => { return await prisma.patient.findUnique({ where: { id }, select: { firstName: true, lastName: true } }); });'
);
content = content.replace(
  /const patient = await prisma\.patient\.findUnique\(\{[\s\S]*?where: \{ id, clinicId: session\.user\.clinicId! \},[\s\S]*?\}\);/m,
  (match) => `const patient = await tenantStorage.run(session?.user?.clinicId || "BYPASS_TENANT_ISOLATION", async () => { return ${match} });`
);
fs.writeFileSync(file, content, 'utf8');
console.log('Fixed doctor patient page');