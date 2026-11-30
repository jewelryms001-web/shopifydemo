#!/usr/bin/env npx tsx
/**
 * Export current failures from Postgres History (latest snapshot per URL).
 * Usage (from repo root, DATABASE_URL in env or apps/portal/.env):
 *   npx tsx scripts/export-failed-runs.ts
 *   npx tsx scripts/export-failed-runs.ts --format=csv --out=/tmp/failed-runs.csv
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const text = fs.readFileSync(filePath, 'utf8');
  for (const line of text.split('\n')) {
      const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!m) continue;
    const key = m[1];
    let val = m[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] == null || process.env[key] === '') process.env[key] = val;
  }
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadEnvFile(path.join(repoRoot, 'apps/portal/.env'));
loadEnvFile(path.join(repoRoot, '.env'));

import {
  buildFailedRunsExport,
  failedRunsClusterSummaryText,
  failedRunsExportToCsv,
  failedRunsExportToTsv,
} from '../apps/portal/lib/failed-runs-export';
import { listRunSnapshotsBulk, postgresConfigured } from '../apps/portal/lib/jobs-pg';

function argValue(name: string) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=').slice(1).join('=') : null;
}

async function main() {
  if (!postgresConfigured()) {
    console.error('DATABASE_URL is not set — point at Render Postgres (apps/portal/.env).');
    process.exit(1);
  }

  const format = (argValue('format') || 'json').toLowerCase();
  const out = argValue('out');
  const maxRows = Number(argValue('maxRows') || 3000);

  const rows = await listRunSnapshotsBulk(maxRows);
  const data = buildFailedRunsExport(rows);

  let body = '';
  let ext = 'json';
  if (format === 'tsv') {
    body = failedRunsExportToTsv(data);
    ext = 'tsv';
  } else if (format === 'csv') {
    body = failedRunsExportToCsv(data);
    ext = 'csv';
  } else if (format === 'summary' || format === 'text') {
    body = failedRunsClusterSummaryText(data);
    ext = 'txt';
  } else {
    body = JSON.stringify(data, null, 2);
    ext = 'json';
  }

  if (out) {
    fs.writeFileSync(out, body, 'utf8');
    console.error(`Wrote ${out} · failures=${data.currentFailureCount} · urls=${data.uniqueUrls}`);
  } else {
    process.stdout.write(body);
    if (!body.endsWith('\n')) process.stdout.write('\n');
  }

  if (!out && format === 'json') {
    console.error(
      `— failures=${data.currentFailureCount} clusters=${data.clusters.length} (stderr summary)`,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});