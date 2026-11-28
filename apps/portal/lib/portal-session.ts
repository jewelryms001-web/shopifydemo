import type { ProductRecord } from './product-types';

const RUN_SNAPSHOT_KEY = 'portalRunSnapshot';
const ACTIVE_JOB_KEY = 'portalActiveJob';

export type PortalRunSnapshot = {
  jobId: string;
  url: string;
  product: ProductRecord;
  savedAt: string;
  durationMs?: number;
  finishedAt?: string;
};

export type PortalActiveJob = {
  jobId: string;
  url: string;
  startedAt: string;
};

export function readRunSnapshot(): PortalRunSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(RUN_SNAPSHOT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PortalRunSnapshot;
  } catch {
    return null;
  }
}

export function writeRunSnapshot(snapshot: PortalRunSnapshot) {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(RUN_SNAPSHOT_KEY, JSON.stringify(snapshot));
}

export function clearRunSnapshot() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(RUN_SNAPSHOT_KEY);
}

export function readActiveJob(): PortalActiveJob | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(ACTIVE_JOB_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PortalActiveJob;
  } catch {
    return null;
  }
}

export function writeActiveJob(job: PortalActiveJob) {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(ACTIVE_JOB_KEY, JSON.stringify(job));
}

export function clearActiveJob() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(ACTIVE_JOB_KEY);
}
