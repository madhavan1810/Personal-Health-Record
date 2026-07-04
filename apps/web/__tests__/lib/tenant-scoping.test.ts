import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

/**
 * Regression guard for a real bug that shipped to `main`:
 *
 *   tenantStorage.run(session?.user?.clinicId || "BYPASS_TENANT_ISOLATION", ...)
 *
 * `"BYPASS_TENANT_ISOLATION"` is a privileged sentinel that the Prisma extension
 * in lib/prisma.ts treats as "skip clinicId scoping entirely" (see `withTenantBypass`).
 * Using it as a `||` fallback for a possibly-missing session field means any request
 * with a falsy clinicId silently returns UNSCOPED, CROSS-CLINIC data instead of failing.
 *
 * This test statically scans the app source for that exact anti-pattern so it can
 * never be copy-pasted back in without CI catching it immediately.
 */

const ROOT = join(__dirname, '..', '..', 'app');
const DANGEROUS_PATTERN = /session\??\.user\??\.clinicId\s*\|\|\s*["']BYPASS_TENANT_ISOLATION["']/;

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === 'node_modules' || entry === '__tests__') continue;
      walk(full, files);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

describe('Tenant isolation — no accidental bypass fallback', () => {
  it('never uses BYPASS_TENANT_ISOLATION as a fallback for a possibly-missing clinicId', () => {
    const offenders: string[] = [];

    for (const file of walk(ROOT)) {
      const content = readFileSync(file, 'utf-8');
      if (DANGEROUS_PATTERN.test(content)) {
        offenders.push(file);
      }
    }

    expect(
      offenders,
      `Found the tenant-bypass fallback anti-pattern in:\n${offenders.join('\n')}\n\n` +
        `A missing session.user.clinicId must redirect/reject, never silently fall back ` +
        `to the "BYPASS_TENANT_ISOLATION" sentinel — that sentinel is reserved for the ` +
        `explicit, audited withTenantBypass() escape hatch only.`
    ).toEqual([]);
  });
});
