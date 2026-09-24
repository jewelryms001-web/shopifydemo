import { NextResponse } from 'next/server';
import { countJobsByStatus, listRunSnapshots, postgresConfigured } from '@/lib/jobs-pg';
import { emptyAnalytics, productFromPayload, type RunAnalytics } from '@/lib/run-history';

export const runtime = 'nodejs';

function topCounts(map: Map<string, number>, limit = 8) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key, count]) => ({ key, count }));
}

export async function GET(req: Request) {
  if (!postgresConfigured()) {
    return NextResponse.json({
      configured: false,
      analytics: emptyAnalytics(),
      message: 'DATABASE_URL not set on portal — analytics appear after Render Postgres is linked.',
    });
  }

  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get('limit') || 300);

  try {
    const rows = await listRunSnapshots(Math.min(limit, 500));
    const jobCounts = await countJobsByStatus();

    const vendorMap = new Map<string, number>();
    const promptMap = new Map<string, number>();
    const qaMap = new Map<string, number>();
    const dayMap = new Map<string, number>();

    let qaPass = 0;
    let qaFail = 0;
    let shopifyCount = 0;
    let scoreSum = 0;
    let scoreN = 0;
    let overlapSum = 0;
    let overlapN = 0;

    for (const row of rows) {
      const p = productFromPayload(row.payload_json);
      if (!p) continue;

      const vendor = p.vendor?.trim() || 'Unknown';
      vendorMap.set(vendor, (vendorMap.get(vendor) || 0) + 1);

      const prompt = p.promptId?.trim() || '—';
      promptMap.set(prompt, (promptMap.get(prompt) || 0) + 1);

      const qa = (p.qaStatus || '—').trim().toUpperCase();
      qaMap.set(qa, (qaMap.get(qa) || 0) + 1);
      if (qa === 'PASS') qaPass += 1;
      if (qa.startsWith('FAIL')) qaFail += 1;

      if (p.shopifyProductUrl?.startsWith('http')) shopifyCount += 1;

      if (p.aiScore != null && Number.isFinite(p.aiScore)) {
        scoreSum += p.aiScore;
        scoreN += 1;
      }
      if (p.overlapPercent != null && Number.isFinite(p.overlapPercent)) {
        overlapSum += p.overlapPercent;
        overlapN += 1;
      }

      const day = String(row.created_at).slice(0, 10);
      dayMap.set(day, (dayMap.get(day) || 0) + 1);
    }

    const analytics: RunAnalytics = {
      totalSnapshots: rows.length,
      totalJobs: jobCounts.total,
      jobsComplete: jobCounts.complete,
      jobsFailed: jobCounts.failed,
      qaPassCount: qaPass,
      qaFailCount: qaFail,
      shopifyUrlCount: shopifyCount,
      avgAiScore: scoreN ? Math.round((scoreSum / scoreN) * 10) / 10 : null,
      avgOverlapPercent: overlapN ? Math.round((overlapSum / overlapN) * 10) / 10 : null,
      byVendor: topCounts(vendorMap).map(({ key, count }) => ({ vendor: key, count })),
      byPrompt: topCounts(promptMap).map(({ key, count }) => ({ promptId: key, count })),
      byQaStatus: topCounts(qaMap, 12).map(({ key, count }) => ({ qaStatus: key, count })),
      byDay: [...dayMap.entries()]
        .sort((a, b) => b[0].localeCompare(a[0]))
        .slice(0, 14)
        .map(([day, count]) => ({ day, count })),
    };

    return NextResponse.json({ configured: true, analytics });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Analytics failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
