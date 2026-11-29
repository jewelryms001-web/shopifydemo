import type { SnapshotListRow } from './jobs-pg';
import { productFromPayload } from './run-history';

export type SnapshotFilters = {
  productUrl?: string;
  qaUserId?: string;
  productCategory?: string;
  collection?: string;
  shopifyCategory?: string;
  batchId?: string;
  batchName?: string;
};

export function parseSnapshotFilters(searchParams: URLSearchParams): SnapshotFilters {
  const pick = (key: string) => {
    const v = searchParams.get(key)?.trim();
    return v && v !== 'all' ? v : undefined;
  };
  return {
    productUrl: pick('url'),
    qaUserId: pick('qaUserId'),
    productCategory: pick('productCategory'),
    collection: pick('collection'),
    shopifyCategory: pick('shopifyCategory'),
    batchId: pick('batchId'),
    batchName: pick('batchName'),
  };
}

export function applySnapshotFilters(
  rows: SnapshotListRow[],
  filters: SnapshotFilters,
): SnapshotListRow[] {
  return rows.filter((row) => {
    if (filters.productUrl) {
      const want = filters.productUrl.toLowerCase();
      if (!row.product_url.toLowerCase().includes(want)) return false;
    }
    if (filters.qaUserId) {
      if ((row.qa_user_id || '') !== filters.qaUserId) return false;
    }
    if (filters.batchId) {
      if ((row.batch_id || '') !== filters.batchId) return false;
    }
    if (filters.batchName) {
      const name = (row.batch_name || '').trim();
      if (name !== filters.batchName) return false;
    }
    const needsPayload =
      Boolean(filters.productCategory) ||
      Boolean(filters.collection) ||
      Boolean(filters.shopifyCategory);
    if (!needsPayload) return true;
    const p = productFromPayload(row.payload_json);
    if (!p) return false;
    if (filters.productCategory && (p.productCategory || '').trim() !== filters.productCategory) {
      return false;
    }
    if (filters.collection && (p.collection || '').trim() !== filters.collection) {
      return false;
    }
    if (filters.shopifyCategory) {
      const sc = (p.shopifyCategory || p.productCategory || '').trim();
      if (sc !== filters.shopifyCategory) return false;
    }
    return true;
  });
}

export function collectFilterOptions(rows: SnapshotListRow[]) {
  const productCategory = new Set<string>();
  const collection = new Set<string>();
  const shopifyCategory = new Set<string>();
  const qaUsers = new Map<string, string>();
  const batches = new Map<string, string>();

  for (const row of rows) {
    if (row.batch_id && row.batch_name) {
      batches.set(row.batch_id, row.batch_name);
    }
    const p = productFromPayload(row.payload_json);
    if (!p) continue;
    if (p.productCategory?.trim()) productCategory.add(p.productCategory.trim());
    if (p.collection?.trim()) collection.add(p.collection.trim());
    const sc = (p.shopifyCategory || '').trim();
    if (sc) shopifyCategory.add(sc);
    if (row.qa_user_id && row.qa_tester_name) {
      qaUsers.set(row.qa_user_id, row.qa_tester_name);
    }
  }

  return {
    productCategories: [...productCategory].sort(),
    collections: [...collection].sort(),
    shopifyCategories: [...shopifyCategory].sort(),
    qaUsers: [...qaUsers.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    batches: [...batches.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

const ANALYTICS_SAMPLE_LIMITS = [10, 50, 100, 300, 500, 1000] as const;

export function parseAnalyticsLimit(raw: string | null) {
  const n = Number(raw || 300);
  if (ANALYTICS_SAMPLE_LIMITS.includes(n as (typeof ANALYTICS_SAMPLE_LIMITS)[number])) {
    return n;
  }
  return 300;
}
