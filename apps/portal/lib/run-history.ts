import type { ProductRecord } from './product-types';
import { enrichProductVariantProvenance } from './variant-source';
import type { JobStatus } from './jobs-pg';

export type RunHistoryTiming = {
  startedAt: string;
  finishedAt: string;
  durationMs: number;
};

/** Wall-clock run duration from DB timestamps (batch item or product job → snapshot). */
export function deriveRunHistoryTiming(input: {
  snapshotCreatedAt: string;
  jobCreatedAt?: string | null;
  jobUpdatedAt?: string | null;
  batchStartedAt?: string | null;
  batchFinishedAt?: string | null;
}): RunHistoryTiming | null {
  const finishedAt =
    input.batchFinishedAt || input.jobUpdatedAt || input.snapshotCreatedAt;
  const startedAt = input.batchStartedAt || input.jobCreatedAt || null;
  if (!startedAt) return null;
  const startMs = new Date(startedAt).getTime();
  const endMs = new Date(finishedAt).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return null;
  return { startedAt, finishedAt, durationMs: endMs - startMs };
}

export type RunHistoryRow = {
  snapshotId: string;
  jobId: string;
  productUrl: string;
  createdAt: string;
  jobStatus: JobStatus | null;
  errorMessage: string | null;
  title: string;
  vendor: string;
  productCategory: string;
  promptId: string;
  qaStatus: string;
  aiScore: number | null;
  overlapPercent: number | null;
  shopifyProductUrl: string;
  scrapeStatus: string;
  qaTesterName: string | null;
  qaUserId: string | null;
  /** Set when this run was started from the Batch tab. */
  batchId: string | null;
  batchName: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  payload: ProductRecord;
};

export function productFromPayload(raw: ProductRecord | string): ProductRecord | null {
  let p: ProductRecord | null = null;
  if (typeof raw === 'string') {
    try {
      p = JSON.parse(raw) as ProductRecord;
    } catch {
      return null;
    }
  } else {
    p = raw;
  }
  if (!p) return null;
  return enrichProductVariantProvenance(p);
}

export function summarizeRunHistoryRow(
  snapshotId: string,
  jobId: string,
  productUrl: string,
  createdAt: string,
  payload: ProductRecord | string,
  jobStatus: JobStatus | null,
  errorMessage: string | null,
  qaUserId: string | null = null,
  qaTesterName: string | null = null,
  batchId: string | null = null,
  batchName: string | null = null,
  jobCreatedAt: string | null = null,
  batchStartedAt: string | null = null,
  batchFinishedAt: string | null = null,
  jobUpdatedAt: string | null = null,
): RunHistoryRow | null {
  const p = productFromPayload(payload);
  if (!p) return null;
  const timing = deriveRunHistoryTiming({
    snapshotCreatedAt: createdAt,
    jobCreatedAt,
    jobUpdatedAt,
    batchStartedAt,
    batchFinishedAt,
  });
  return {
    snapshotId,
    jobId,
    productUrl,
    createdAt,
    jobStatus,
    errorMessage,
    title: p.title || '—',
    vendor: p.vendor || '—',
    productCategory: p.productCategory || '—',
    promptId: p.promptId || '—',
    qaStatus: p.qaStatus || '—',
    aiScore: p.aiScore,
    overlapPercent: p.overlapPercent,
    shopifyProductUrl: p.shopifyProductUrl || '',
    scrapeStatus: p.scrapeStatus || '',
    qaUserId,
    qaTesterName,
    batchId,
    batchName,
    startedAt: timing?.startedAt ?? jobCreatedAt ?? null,
    finishedAt: timing?.finishedAt ?? createdAt,
    durationMs: timing?.durationMs ?? null,
    payload: p,
  };
}

export type ProjectObjectiveMetric = {
  id: string;
  label: string;
  value: string;
  detail: string;
};

export type PipelineFunnelStep = {
  stage: string;
  count: number;
  pct: number;
};

export type RunAnalytics = {
  totalSnapshots: number;
  totalJobs: number;
  jobsComplete: number;
  jobsFailed: number;
  qaPassCount: number;
  qaFailCount: number;
  qaScore90PlusCount: number;
  shopifyUrlCount: number;
  uniqueProductUrls: number;
  rerunUrlCount: number;
  avgAiScore: number | null;
  avgOverlapPercent: number | null;
  sheetContractCount: number;
  sheetContractPct: number;
  shopifyPublishPct: number;
  objectives: ProjectObjectiveMetric[];
  pipelineFunnel: PipelineFunnelStep[];
  byVendor: { vendor: string; count: number }[];
  byPrompt: { promptId: string; count: number }[];
  byCategory: { category: string; count: number }[];
  byScrapeStatus: { scrapeStatus: string; count: number }[];
  byQaStatus: { qaStatus: string; count: number }[];
  byDay: { day: string; count: number }[];
};

export function emptyAnalytics(): RunAnalytics {
  return {
    totalSnapshots: 0,
    totalJobs: 0,
    jobsComplete: 0,
    jobsFailed: 0,
    qaPassCount: 0,
    qaFailCount: 0,
    qaScore90PlusCount: 0,
    shopifyUrlCount: 0,
    uniqueProductUrls: 0,
    rerunUrlCount: 0,
    avgAiScore: null,
    avgOverlapPercent: null,
    sheetContractCount: 0,
    sheetContractPct: 0,
    shopifyPublishPct: 0,
    objectives: [],
    pipelineFunnel: [],
    byVendor: [],
    byPrompt: [],
    byCategory: [],
    byScrapeStatus: [],
    byQaStatus: [],
    byDay: [],
  };
}
