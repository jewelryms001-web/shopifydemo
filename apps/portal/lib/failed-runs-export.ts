import type { SnapshotListRow } from './jobs-pg';
import { productFromPayload } from './run-history';
import { normalizeProductUrl } from './normalize-product-url';

export type IssueTypeCode =
  | 'KMS_ROUTE'
  | 'KMS_CONFLICT'
  | 'COPY_FAIL'
  | 'ACCURACY_FAIL'
  | 'SCRAPE_VARIANT'
  | 'NEEDS_REVIEW'
  | 'OTHER';

export const ISSUE_TYPE_LABEL: Record<IssueTypeCode, string> = {
  KMS_ROUTE: 'Preload mismatch',
  KMS_CONFLICT: 'Conflicting setup',
  COPY_FAIL: 'Copy too similar',
  ACCURACY_FAIL: 'Content accuracy',
  SCRAPE_VARIANT: 'Variants / scrape',
  NEEDS_REVIEW: 'Needs review',
  OTHER: 'Other',
};

export type FailedRunExportItem = {
  snapshotId: string;
  jobId: string;
  productUrl: string;
  normalizedUrl: string;
  finishedAt: string;
  vendor: string;
  productCategory: string;
  collection: string;
  promptId: string;
  variantPresetId: string;
  variantProfile: string;
  qaStatus: string;
  aiScore: number | null;
  overlapPercent: number | null;
  qaIssues: string;
  sourceTitle: string;
  generatedTitle: string;
  sourceDescriptionSnippet: string;
  generatedDescriptionSnippet: string;
  shopifyProductUrl: string;
  scrapeStatus: string;
  issueType: IssueTypeCode;
  issueTypeLabel: string;
  issueConfidence: 'high' | 'medium' | 'low';
  clusterKey: string;
};

export type FailedRunCluster = {
  clusterKey: string;
  issueType: IssueTypeCode;
  issueTypeLabel: string;
  vendor: string;
  promptId: string;
  count: number;
  newestFinishedAt: string;
  urls: string[];
  exampleSourceTitle: string;
  exampleGeneratedTitle: string;
  exampleQaIssues: string;
};

/** JSON bundle for offline review (e.g. paste into an analysis workflow). */
export function failedRunsAnalysisJson(items: FailedRunExportItem[]) {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      failureCount: items.length,
      rows: items.map((row) => ({
        snapshotId: row.snapshotId,
        productUrl: row.productUrl,
        finishedAt: row.finishedAt,
        vendor: row.vendor,
        issueType: row.issueType,
        issueTypeLabel: row.issueTypeLabel,
        clusterKey: row.clusterKey,
        preload: {
          productCategory: row.productCategory,
          collection: row.collection,
          promptId: row.promptId,
          variantPresetId: row.variantPresetId,
          variantProfile: row.variantProfile,
        },
        qa: {
          status: row.qaStatus,
          aiScore: row.aiScore,
          overlapPercent: row.overlapPercent,
          issues: row.qaIssues,
        },
        compare: {
          sourceTitle: row.sourceTitle,
          generatedTitle: row.generatedTitle,
          sourceDescriptionSnippet: row.sourceDescriptionSnippet,
          generatedDescriptionSnippet: row.generatedDescriptionSnippet,
        },
        scrapeStatus: row.scrapeStatus,
        shopifyProductUrl: row.shopifyProductUrl,
      })),
    },
    null,
    2,
  );
}

/** Latest snapshot PASS after an older FAIL for the same URL (within loaded history). */
export type QualityUrlCleared = {
  productUrl: string;
  normalizedUrl: string;
  vendor: string;
  failedAt: string;
  passedAt: string;
  failedSnapshotId: string;
  passedSnapshotId: string;
  failedQaStatus: string;
  passedQaStatus: string;
};

export type FailedRunsExport = {
  exportedAt: string;
  snapshotRowsScanned: number;
  uniqueUrls: number;
  currentFailureCount: number;
  resolvedPassCount: number;
  items: FailedRunExportItem[];
  clusters: FailedRunCluster[];
  /** URLs whose newest run PASSes after a prior FAIL in the scan window (post–KMS-fix re-runs). */
  recentlyCleared: QualityUrlCleared[];
};

function groupSnapshotsByUrl(rowsNewestFirst: SnapshotListRow[]) {
  const map = new Map<string, SnapshotListRow[]>();
  for (const row of rowsNewestFirst) {
    const key = normalizeProductUrl(row.product_url);
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  return map;
}

function qaStatusFromSnapshot(row: SnapshotListRow) {
  const p = productFromPayload(row.payload_json);
  return p?.qaStatus ?? '';
}

function vendorFromSnapshot(row: SnapshotListRow) {
  const p = productFromPayload(row.payload_json);
  return String(p?.vendor || '').trim() || '—';
}

/** Find fail → pass transitions per URL (newest must be PASS). */
export function buildRecentlyCleared(rowsNewestFirst: SnapshotListRow[]): QualityUrlCleared[] {
  const groups = groupSnapshotsByUrl(rowsNewestFirst);
  const out: QualityUrlCleared[] = [];
  for (const [, snapshots] of groups) {
    if (snapshots.length < 2) continue;
    const latest = snapshots[0];
    const latestQa = qaStatusFromSnapshot(latest);
    if (!isQaPassStatus(latestQa)) continue;
    const priorFail = snapshots.find((s, i) => i > 0 && isQaFailedStatus(qaStatusFromSnapshot(s)));
    if (!priorFail) continue;
    const failQa = qaStatusFromSnapshot(priorFail);
    out.push({
      productUrl: latest.product_url,
      normalizedUrl: normalizeProductUrl(latest.product_url),
      vendor: vendorFromSnapshot(latest) !== '—' ? vendorFromSnapshot(latest) : vendorFromSnapshot(priorFail),
      failedAt: priorFail.created_at,
      passedAt: latest.created_at,
      failedSnapshotId: priorFail.id,
      passedSnapshotId: latest.id,
      failedQaStatus: failQa,
      passedQaStatus: latestQa,
    });
  }
  out.sort((a, b) => b.passedAt.localeCompare(a.passedAt));
  return out;
}

function snippet(text: string, max = 220) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

export function qaStatusNormalized(status: string) {
  return String(status || '').trim().toUpperCase();
}

export function isQaPassStatus(status: string) {
  const q = qaStatusNormalized(status);
  return q === 'PASS' || q === 'PASS_NO_IMAGE';
}

export function isQaFailedStatus(status: string) {
  const q = qaStatusNormalized(status);
  if (!q) return false;
  if (isQaPassStatus(status)) return false;
  if (q === 'NEEDS_REVIEW') return true;
  return q.startsWith('FAIL') || q.startsWith('BLOCKED');
}

export function classifyIssueType(input: {
  qaStatus: string;
  qaIssues: string;
  overlapPercent: number | null;
  promptId: string;
  sourceTitle: string;
  generatedTitle: string;
  sourceDescription: string;
  scrapedVariants: string;
  scrapeStatus: string;
}): { issueType: IssueTypeCode; confidence: 'high' | 'medium' | 'low' } {
  const qa = qaStatusNormalized(input.qaStatus);
  const issues = String(input.qaIssues || '');
  const issuesLower = issues.toLowerCase();
  const source = `${input.sourceTitle} ${input.sourceDescription}`.toLowerCase();
  const prompt = String(input.promptId || '').toLowerCase();

  if (qa === 'NEEDS_REVIEW') {
    return { issueType: 'NEEDS_REVIEW', confidence: 'high' };
  }

  if (qa.includes('FAIL_COPY') || issuesLower.includes('jaccard') || (input.overlapPercent ?? 0) >= 45) {
    if (/cardigan|button-up|button up/.test(source) && /crew|pullover/.test(prompt) && !/cardigan/.test(input.generatedTitle.toLowerCase())) {
      return { issueType: 'KMS_CONFLICT', confidence: 'medium' };
    }
    return { issueType: 'COPY_FAIL', confidence: 'high' };
  }

  if (
    prompt.includes('tee') &&
    /\b(henley|blazer|cardigan|trouser|jean|jacket|coat)\b/.test(source)
  ) {
    return { issueType: 'KMS_ROUTE', confidence: 'high' };
  }

  if (qa.startsWith('FAIL')) {
    if (/material|style|accuracy|henley|cardigan|wrong|mismatch|product type/i.test(issues)) {
      return { issueType: 'ACCURACY_FAIL', confidence: 'medium' };
    }
    return { issueType: 'ACCURACY_FAIL', confidence: 'low' };
  }

  const variants = String(input.scrapedVariants || '').trim();
  if (
    (variants === '[]' || variants === '') &&
    String(input.scrapeStatus || '').toUpperCase() === 'SCRAPED'
  ) {
    return { issueType: 'SCRAPE_VARIANT', confidence: 'medium' };
  }

  return { issueType: 'OTHER', confidence: 'low' };
}

/** Newest snapshot per normalized product URL (input must be newest-first). */
export function pickLatestSnapshotPerUrl(rows: SnapshotListRow[]) {
  const latest = new Map<string, SnapshotListRow>();
  for (const row of rows) {
    const key = normalizeProductUrl(row.product_url);
    if (!latest.has(key)) latest.set(key, row);
  }
  return latest;
}

function rowToExportItem(row: SnapshotListRow): FailedRunExportItem | null {
  const p = productFromPayload(row.payload_json);
  if (!p) return null;

  const qaStatus = p.qaStatus || '';
  const { issueType, confidence } = classifyIssueType({
    qaStatus,
    qaIssues: p.qaIssues || '',
    overlapPercent: p.overlapPercent,
    promptId: p.promptId || '',
    sourceTitle: p.sourceTitle || '',
    generatedTitle: p.title || '',
    sourceDescription: p.sourceDescription || '',
    scrapedVariants: p.scrapedVariants || '',
    scrapeStatus: p.scrapeStatus || '',
  });

  const vendor = p.vendor || '—';
  const promptId = p.promptId || '—';
  const clusterKey = `${vendor}|${promptId}|${issueType}`;

  return {
    snapshotId: row.id,
    jobId: row.job_id,
    productUrl: row.product_url,
    normalizedUrl: normalizeProductUrl(row.product_url),
    finishedAt: row.created_at,
    vendor,
    productCategory: p.productCategory || '—',
    collection: p.collection || '—',
    promptId,
    variantPresetId: p.variantPresetId || '—',
    variantProfile: p.variantProfile || '—',
    qaStatus,
    aiScore: p.aiScore,
    overlapPercent: p.overlapPercent,
    qaIssues: p.qaIssues || '',
    sourceTitle: p.sourceTitle || '',
    generatedTitle: p.title || '',
    sourceDescriptionSnippet: snippet(p.sourceDescription || ''),
    generatedDescriptionSnippet: snippet(p.description || ''),
    shopifyProductUrl: p.shopifyProductUrl || '',
    scrapeStatus: p.scrapeStatus || '',
    issueType,
    issueTypeLabel: ISSUE_TYPE_LABEL[issueType],
    issueConfidence: confidence,
    clusterKey,
  };
}

export function buildFailedRunsExport(
  rowsNewestFirst: SnapshotListRow[],
  opts?: { includePassGolden?: boolean },
): FailedRunsExport {
  const latestMap = pickLatestSnapshotPerUrl(rowsNewestFirst);
  const items: FailedRunExportItem[] = [];
  let resolvedPassCount = 0;

  for (const row of latestMap.values()) {
    const item = rowToExportItem(row);
    if (!item) continue;
    if (isQaPassStatus(item.qaStatus)) {
      resolvedPassCount += 1;
      if (!opts?.includePassGolden) continue;
    }
    if (!isQaFailedStatus(item.qaStatus) && !opts?.includePassGolden) continue;
    items.push(item);
  }

  items.sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));

  const clusterMap = new Map<string, FailedRunCluster>();
  for (const item of items) {
    if (isQaPassStatus(item.qaStatus)) continue;
    const existing = clusterMap.get(item.clusterKey);
    if (!existing) {
      clusterMap.set(item.clusterKey, {
        clusterKey: item.clusterKey,
        issueType: item.issueType,
        issueTypeLabel: item.issueTypeLabel,
        vendor: item.vendor,
        promptId: item.promptId,
        count: 1,
        newestFinishedAt: item.finishedAt,
        urls: [item.productUrl],
        exampleSourceTitle: item.sourceTitle,
        exampleGeneratedTitle: item.generatedTitle,
        exampleQaIssues: snippet(item.qaIssues, 280),
      });
    } else {
      existing.count += 1;
      existing.urls.push(item.productUrl);
      if (item.finishedAt > existing.newestFinishedAt) {
        existing.newestFinishedAt = item.finishedAt;
      }
    }
  }

  const clusters = [...clusterMap.values()].sort((a, b) =>
    b.newestFinishedAt.localeCompare(a.newestFinishedAt),
  );

  return {
    exportedAt: new Date().toISOString(),
    snapshotRowsScanned: rowsNewestFirst.length,
    uniqueUrls: latestMap.size,
    currentFailureCount: items.filter((i) => isQaFailedStatus(i.qaStatus)).length,
    resolvedPassCount,
    items,
    clusters,
    recentlyCleared: buildRecentlyCleared(rowsNewestFirst),
  };
}

const TSV_COLUMNS: (keyof FailedRunExportItem)[] = [
  'productUrl',
  'vendor',
  'productCategory',
  'collection',
  'promptId',
  'variantPresetId',
  'qaStatus',
  'aiScore',
  'overlapPercent',
  'issueTypeLabel',
  'clusterKey',
  'sourceTitle',
  'generatedTitle',
  'qaIssues',
  'finishedAt',
];

function escapeTsvCell(value: unknown) {
  const s = value == null ? '' : String(value);
  return s.replace(/\t/g, ' ').replace(/\r?\n/g, ' ');
}

export function failedRunsExportToTsv(exportData: FailedRunsExport) {
  const header = TSV_COLUMNS.join('\t');
  const lines = exportData.items.map((item) =>
    TSV_COLUMNS.map((k) => escapeTsvCell(item[k])).join('\t'),
  );
  return [header, ...lines].join('\n');
}

export function failedRunsExportToCsv(exportData: FailedRunsExport) {
  const quote = (value: unknown) => {
    const s = value == null ? '' : String(value);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const header = TSV_COLUMNS.join(',');
  const lines = exportData.items.map((item) =>
    TSV_COLUMNS.map((k) => quote(item[k])).join(','),
  );
  return [header, ...lines].join('\n');
}

export function failedRunsClusterSummaryText(exportData: FailedRunsExport) {
  const blocks: string[] = [];
  blocks.push(`Failed runs export · ${exportData.exportedAt}`);
  blocks.push(
    `Current failures: ${exportData.currentFailureCount} · URLs tracked: ${exportData.uniqueUrls} · Resolved (latest PASS): ${exportData.resolvedPassCount}`,
  );
  blocks.push('');

  for (const c of exportData.clusters) {
    blocks.push(`Issue group: ${c.issueTypeLabel} · ${c.vendor} · ${c.promptId}`);
    blocks.push(`Runs: ${c.count}`);
    blocks.push(`Source example: ${c.exampleSourceTitle || '—'}`);
    blocks.push(`Generated example: ${c.exampleGeneratedTitle || '—'}`);
    if (c.exampleQaIssues) blocks.push(`QA: ${c.exampleQaIssues}`);
    blocks.push('URLs:');
    for (const u of c.urls.slice(0, 12)) blocks.push(`  ${u}`);
    if (c.urls.length > 12) blocks.push(`  … +${c.urls.length - 12} more`);
    blocks.push('');
  }

  return blocks.join('\n').trimEnd();
}