import assert from 'node:assert/strict';
import { deriveRunHistoryTiming } from '../apps/portal/lib/run-history';

const start = '2026-11-28T10:00:00.000Z';
const end = '2026-11-28T10:05:30.000Z';

const fromJob = deriveRunHistoryTiming({
  snapshotCreatedAt: end,
  jobCreatedAt: start,
});
assert.equal(fromJob?.durationMs, 5 * 60 * 1000 + 30 * 1000);

const fromBatch = deriveRunHistoryTiming({
  snapshotCreatedAt: end,
  jobCreatedAt: '2026-11-28T09:59:00.000Z',
  batchStartedAt: start,
  batchFinishedAt: end,
});
assert.equal(fromBatch?.durationMs, 5 * 60 * 1000 + 30 * 1000);
assert.equal(fromBatch?.startedAt, start);

console.log('test-run-history-timing: ok');