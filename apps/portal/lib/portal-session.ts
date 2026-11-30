import type { ProductRecord } from './product-types';

const RUN_SNAPSHOT_KEY = 'portalRunSnapshot';
const ACTIVE_JOB_KEY = 'portalActiveJob';
/** Survives refresh + new tabs — used to resume / notify while engine keeps running. */
const WATCHED_JOB_KEY = 'portalWatchedJob';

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

export type PortalWatchedJob = PortalActiveJob & {
  watching: boolean;
  outcome?: 'complete' | 'failed' | null;
};

const WATCH_MAX_AGE_MS = 15 * 60 * 1000;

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

export function writeWatchedJob(job: PortalActiveJob) {
  writeActiveJob(job);
  if (typeof window === 'undefined') return;
  const watched: PortalWatchedJob = { ...job, watching: true, outcome: null };
  localStorage.setItem(WATCHED_JOB_KEY, JSON.stringify(watched));
}

export function readWatchedJob(): PortalWatchedJob | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WATCHED_JOB_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PortalWatchedJob;
  } catch {
    return null;
  }
}

export function watchedJobIsStale(watched: PortalWatchedJob) {
  const ageMs = Date.now() - new Date(watched.startedAt).getTime();
  return ageMs > WATCH_MAX_AGE_MS;
}

export function markWatchedJobOutcome(
  job: PortalActiveJob,
  outcome: 'complete' | 'failed',
) {
  if (typeof window === 'undefined') return;
  const watched: PortalWatchedJob = { ...job, watching: false, outcome };
  localStorage.setItem(WATCHED_JOB_KEY, JSON.stringify(watched));
}

export function clearWatchedJob() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(WATCHED_JOB_KEY);
}

/** Resume token: same-tab session first, then cross-tab local watch. */
export function readResumeJob(): PortalActiveJob | null {
  const active = readActiveJob();
  if (active) return active;
  const watched = readWatchedJob();
  if (watched?.watching && !watchedJobIsStale(watched)) {
    return { jobId: watched.jobId, url: watched.url, startedAt: watched.startedAt };
  }
  return null;
}

export function clearActiveJob() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(ACTIVE_JOB_KEY);
}

export function clearAllRunWatchState() {
  clearActiveJob();
  clearWatchedJob();
}

/** True when this browser still holds an in-flight job (same or other tab). */
export function engineTabIsBusy(): boolean {
  const active = readActiveJob();
  if (active?.jobId) return true;
  const watched = readWatchedJob();
  return Boolean(watched?.watching && !watchedJobIsStale(watched));
}
