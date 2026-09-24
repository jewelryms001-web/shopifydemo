import type { ProductRecord } from './product-types';
import type { JobStatus } from './jobs-pg';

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
  payload: ProductRecord;
};

export function productFromPayload(raw: ProductRecord | string): ProductRecord | null {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as ProductRecord;
    } catch {
      return null;
    }
  }
  return raw;
}

export function summarizeRunHistoryRow(
  snapshotId: string,
  jobId: string,
  productUrl: string,
  createdAt: string,
  payload: ProductRecord | string,
  jobStatus: JobStatus | null,
  errorMessage: string | null,
): RunHistoryRow | null {
  const p = productFromPayload(payload);
  if (!p) return null;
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
    payload: p,
  };
}

export type RunAnalytics = {
  totalSnapshots: number;
  totalJobs: number;
  jobsComplete: number;
  jobsFailed: number;
  qaPassCount: number;
  qaFailCount: number;
  shopifyUrlCount: number;
  avgAiScore: number | null;
  avgOverlapPercent: number | null;
  byVendor: { vendor: string; count: number }[];
  byPrompt: { promptId: string; count: number }[];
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
    shopifyUrlCount: 0,
    avgAiScore: null,
    avgOverlapPercent: null,
    byVendor: [],
    byPrompt: [],
    byQaStatus: [],
    byDay: [],
  };
}
