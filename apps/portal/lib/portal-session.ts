import type { AudienceChoice, AudienceGender } from './audience-gender';
import { normalizeProductUrl } from './normalize-product-url';
import type { ProductRecord } from './product-types';

const RUN_SNAPSHOT_KEY = 'portalRunSnapshot';
const ACTIVE_JOB_KEY = 'portalActiveJob';
/** Survives refresh + new tabs — used to resume / notify while engine keeps running. */
export const PORTAL_WATCHED_JOB_STORAGE_KEY = 'portalWatchedJob';
const WATCHED_JOB_KEY = PORTAL_WATCHED_JOB_STORAGE_KEY;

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
const AUDIENCE_PREF_KEY = 'portalAudiencePrefByUrl';
const AUDIENCE_PREF_MAX = 250;

type AudiencePrefStore = Record<string, AudienceChoice>;

function readAudiencePrefStore(): AudiencePrefStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(AUDIENCE_PREF_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as AudiencePrefStore;
  } catch {
    return {};
  }
}

function writeAudiencePrefStore(store: AudiencePrefStore) {
  if (typeof window === 'undefined') return;
  const keys = Object.keys(store);
  if (keys.length > AUDIENCE_PREF_MAX) {
    const drop = keys.length - AUDIENCE_PREF_MAX;
    for (const k of keys.slice(0, drop)) delete store[k];
  }
  localStorage.setItem(AUDIENCE_PREF_KEY, JSON.stringify(store));
}

/** Last Product-tab audience pick for a URL (survives Quality re-run and refresh). */
export function readAudiencePreference(url: string): AudienceChoice | null {
  const key = normalizeProductUrl(url);
  if (!key.startsWith('http')) return null;
  const choice = readAudiencePrefStore()[key];
  if (
    choice === 'auto' ||
    choice === 'men' ||
    choice === 'women' ||
    choice === 'kids' ||
    choice === 'unisex'
  ) {
    return choice;
  }
  return null;
}

export function writeAudiencePreference(url: string, choice: AudienceChoice) {
  const key = normalizeProductUrl(url);
  if (!key.startsWith('http')) return;
  if (choice === 'auto') return;
  const store = readAudiencePrefStore();
  store[key] = choice;
  writeAudiencePrefStore(store);
}

/** After a run, remember a concrete Men/Women/Kids pick when the engine resolved one. */
export function rememberAudienceFromResolvedGender(url: string, gender: AudienceGender) {
  writeAudiencePreference(url, gender);
}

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
