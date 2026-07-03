const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const routersDir = path.join(__dirname, 'apps/web/server/trpc');
const files = fs.readdirSync(routersDir).filter(f => f.endsWith('.ts') && f !== '_base.ts' && f !== 'index.ts');

let auditMarkdown = '# TRPC Procedures Sync Audit\n\n';
auditMarkdown += '| Router | Procedure | UI Usages |\n';
auditMarkdown += '|---|---|---|\n';

let hasOrphans = false;

for (const file of files) {
  const routerName = file.replace('.ts', '');
  const content = fs.readFileSync(path.join(routersDir, file), 'utf8');
  
  // Very basic regex to find procedures
  const procedureRegex = /([a-zA-Z0-9_]+):\s+(protectedProcedure|publicProcedure|clinicScopedProcedure)/g;
  let match;
  while ((match = procedureRegex.exec(content)) !== null) {
    const procName = match[1];
    
    // Search for usage in UI
    const searchString = `.${procName}`;
    try {
      // Look for any mention of the procedure name in trpc calls in UI
      const output = execSync(`findstr /S /M /I /C:"${searchString}" apps\\web\\app\\*.tsx apps\\web\\components\\*.tsx`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
      
      const usageCount = output.trim().split('\n').filter(Boolean).length;
      if (usageCount === 0) {
        auditMarkdown += `| ${routerName} | ${procName} | ⚠️ Orphaned |\n`;
        hasOrphans = true;
      } else {
        auditMarkdown += `| ${routerName} | ${procName} | ${usageCount} files |\n`;
      }
    } catch (e) {
      // Findstr returns error if no matches found
      auditMarkdown += `| ${routerName} | ${procName} | ⚠️ Orphaned |\n`;
      hasOrphans = true;
    }
  }
}

fs.writeFileSync('SYNC_AUDIT.md', auditMarkdown);
console.log('Audit generated');
