import type { SnapshotListRow } from './jobs-pg';
import { productFromPayload, type RunAnalytics } from './run-history';

function pct(n: number, total: number) {
  if (!total) return 0;
  return Math.round((n / total) * 1000) / 10;
}

function topCounts(map: Map<string, number>, limit = 10) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key, count]) => ({ key, count }));
}

export function computeRunAnalytics(
  rows: SnapshotListRow[],
  jobCounts: { total: number; complete: number; failed: number },
): RunAnalytics {
  const vendorMap = new Map<string, number>();
  const promptMap = new Map<string, number>();
  const qaMap = new Map<string, number>();
  const categoryMap = new Map<string, number>();
  const scrapeMap = new Map<string, number>();
  const dayMap = new Map<string, number>();
  const urlRunCounts = new Map<string, number>();

  let qaPass = 0;
  let qaFail = 0;
  let qaScore90Plus = 0;
  let shopifyCount = 0;
  let scoreSum = 0;
  let scoreN = 0;
  let overlapSum = 0;
  let overlapN = 0;

  let hasScrape = 0;
  let hasTitle = 0;
  let hasQa = 0;
  let sheetContract = 0;
  let hasPromptAndCategory = 0;
  let hasTaxonomyGid = 0;
  let qaQualityOk = 0;

  for (const row of rows) {
    const p = productFromPayload(row.payload_json);
    if (!p) continue;

    const urlKey = (p.productUrl || row.product_url || '').trim().toLowerCase();
    if (urlKey) urlRunCounts.set(urlKey, (urlRunCounts.get(urlKey) || 0) + 1);

    vendorMap.set(p.vendor?.trim() || 'Unknown', (vendorMap.get(p.vendor?.trim() || 'Unknown') || 0) + 1);
    promptMap.set(p.promptId?.trim() || '—', (promptMap.get(p.promptId?.trim() || '—') || 0) + 1);
    categoryMap.set(
      p.productCategory?.trim() || '—',
      (categoryMap.get(p.productCategory?.trim() || '—') || 0) + 1,
    );
    scrapeMap.set(
      p.scrapeStatus?.trim() || '—',
      (scrapeMap.get(p.scrapeStatus?.trim() || '—') || 0) + 1,
    );

    const qa = (p.qaStatus || '—').trim().toUpperCase();
    qaMap.set(qa, (qaMap.get(qa) || 0) + 1);
    if (qa === 'PASS') qaPass += 1;
    if (qa.startsWith('FAIL')) qaFail += 1;

    if (p.aiScore != null && p.aiScore >= 90) qaScore90Plus += 1;
    if (qa === 'PASS' || (p.aiScore != null && p.aiScore >= 90)) qaQualityOk += 1;
    if (p.shopifyProductUrl?.startsWith('http')) shopifyCount += 1;

    if (p.aiScore != null && Number.isFinite(p.aiScore)) {
      scoreSum += p.aiScore;
      scoreN += 1;
    }
    if (p.overlapPercent != null && Number.isFinite(p.overlapPercent)) {
      overlapSum += p.overlapPercent;
      overlapN += 1;
    }

    const scrapeOk = Boolean(p.scrapeStatus?.trim());
    const titleOk = Boolean(p.title?.trim());
    const qaOk = Boolean(p.qaStatus?.trim());
    if (scrapeOk) hasScrape += 1;
    if (titleOk) hasTitle += 1;
    if (qaOk) hasQa += 1;
    if (scrapeOk && titleOk && qaOk) sheetContract += 1;
    if (p.promptId?.trim() && p.productCategory?.trim()) hasPromptAndCategory += 1;
    if (p.taxonomyCategoryGid?.trim()) hasTaxonomyGid += 1;

    dayMap.set(String(row.created_at).slice(0, 10), (dayMap.get(String(row.created_at).slice(0, 10)) || 0) + 1);
  }

  const n = rows.length;
  const uniqueUrls = urlRunCounts.size;
  let rerunUrls = 0;
  for (const c of urlRunCounts.values()) {
    if (c > 1) rerunUrls += 1;
  }

  const objectives = [
    {
      id: 'O1',
      label: 'Sheet contract (scrape + title + QA on snapshot)',
      value: `${pct(sheetContract, n)}%`,
      detail: `${sheetContract} of ${n} snapshots`,
    },
    {
      id: 'O2',
      label: 'Portal outcome → Shopify URL on sheet',
      value: `${pct(shopifyCount, n)}%`,
      detail: `${shopifyCount} with Shopify Product URL`,
    },
    {
      id: 'O3',
      label: 'Same URL re-run (history depth)',
      value: String(rerunUrls),
      detail: `${uniqueUrls} unique URLs · ${rerunUrls} URLs with 2+ runs`,
    },
    {
      id: 'O4',
      label: 'Lookups present (prompt + category)',
      value: `${pct(hasPromptAndCategory, n)}%`,
      detail: 'Prompt ID and product category both set',
    },
    {
      id: 'O5',
      label: 'Taxonomy GID captured',
      value: `${pct(hasTaxonomyGid, n)}%`,
      detail: 'Shopify Standard Taxonomy GID on snapshot',
    },
    {
      id: 'O6',
      label: 'QA quality (PASS or score ≥ 90)',
      value: `${pct(qaQualityOk, n)}%`,
      detail: `PASS: ${qaPass} · score≥90: ${qaScore90Plus}`,
    },
  ];

  const pipelineFunnel = [
    { stage: 'Scrape status', count: hasScrape, pct: pct(hasScrape, n) },
    { stage: 'AI title', count: hasTitle, pct: pct(hasTitle, n) },
    { stage: 'QA recorded', count: hasQa, pct: pct(hasQa, n) },
    { stage: 'Shopify URL', count: shopifyCount, pct: pct(shopifyCount, n) },
  ];

  return {
    totalSnapshots: n,
    totalJobs: jobCounts.total,
    jobsComplete: jobCounts.complete,
    jobsFailed: jobCounts.failed,
    qaPassCount: qaPass,
    qaFailCount: qaFail,
    qaScore90PlusCount: qaScore90Plus,
    shopifyUrlCount: shopifyCount,
    uniqueProductUrls: uniqueUrls,
    rerunUrlCount: rerunUrls,
    avgAiScore: scoreN ? Math.round((scoreSum / scoreN) * 10) / 10 : null,
    avgOverlapPercent: overlapN ? Math.round((overlapSum / overlapN) * 10) / 10 : null,
    sheetContractCount: sheetContract,
    sheetContractPct: pct(sheetContract, n),
    shopifyPublishPct: pct(shopifyCount, n),
    objectives,
    pipelineFunnel,
    byVendor: topCounts(vendorMap).map(({ key, count }) => ({ vendor: key, count })),
    byPrompt: topCounts(promptMap).map(({ key, count }) => ({ promptId: key, count })),
    byCategory: topCounts(categoryMap).map(({ key, count }) => ({ category: key, count })),
    byScrapeStatus: topCounts(scrapeMap, 12).map(({ key, count }) => ({ scrapeStatus: key, count })),
    byQaStatus: topCounts(qaMap, 12).map(({ key, count }) => ({ qaStatus: key, count })),
    byDay: [...dayMap.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 14)
      .map(([day, count]) => ({ day, count })),
  };
}
