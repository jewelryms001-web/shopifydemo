#!/usr/bin/env node
/**
 * Render / production: apply Prisma migrations.
 * If DB was created by old ensureSchema() (tables exist, no _prisma_migrations), baseline init once.
 */
import { execSync } from 'node:child_process';

const INIT_MIGRATION = '20250924180000_init_portal_jobs';

function run(cmd, { allowFail = false } = {}) {
  try {
    const out = execSync(cmd, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });
    return { ok: true, out: out || '' };
  } catch (e) {
    const out = `${e.stdout || ''}${e.stderr || ''}`;
    if (allowFail) return { ok: false, out };
    console.error(out);
    process.exit(e.status ?? 1);
  }
}

function needsBaseline(output) {
  return (
    output.includes('P3005') ||
    output.includes('database schema is not empty') ||
    output.includes('The database schema is not empty')
  );
}

let result = run('npx prisma migrate deploy', { allowFail: true });

if (!result.ok && needsBaseline(result.out)) {
  console.log(
    `[prisma] Existing Postgres detected without migration history — baselining ${INIT_MIGRATION}`,
  );
  run(`npx prisma migrate resolve --applied ${INIT_MIGRATION}`);
  result = run('npx prisma migrate deploy', { allowFail: true });
}

if (!result.ok) {
  console.error(result.out);
  process.exit(1);
}

console.log(result.out.trim() || '[prisma] migrate deploy OK');
