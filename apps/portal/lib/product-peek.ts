import {
  AUDIENCE_CONFIDENT_THRESHOLD,
  detectUnisexFromUrl,
  inferAudience,
  type AudienceGender,
} from './audience-gender';
import { computeProductEnrichment, resolveVendorFromUrl } from './lookup-enrich';
import type { ProductPeek, ProductPeekAudience, ProductPeekLookups } from './product-peek-types';
import type { ScrapeLayer } from './product-types';
import { fetchShopifyProductJson, scrapeProductUrl } from './scrape';

export type { ProductPeek, ProductPeekAudience, ProductPeekLookups } from './product-peek-types';
export { AUDIENCE_CONFIDENT_THRESHOLD } from './audience-gender';

export type PeekOptions = {
  /** Per-request budget for the HTTP read (json tier + html tier share it). */
  timeoutMs?: number;
  /** User / CSV choice — wins over any guess and is reported as `manual`. */
  audienceOverride?: AudienceGender | null;
  /** Typed hints from the Product tab — merged with scraped text. */
  titleHint?: string;
  descriptionHint?: string;
  /** Run lookup rules with the peeked text (needs lookup cache; default true). */
  withLookups?: boolean;
  /** Skip the in-memory cache. */
  fresh?: boolean;
};

/** Plain-text description passed to lookups / Source Description when Run uses peek (no paste). */
export const PEEK_DESCRIPTION_MAX_CHARS = 600;

const DEFAULT_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; peek: ProductPeek }>();

function cacheKey(url: string, o: PeekOptions) {
  return `${url}|${o.audienceOverride ?? ''}|${o.titleHint ?? ''}|${o.descriptionHint ?? ''}|${o.withLookups === false ? 'nl' : 'l'}`;
}

function emptyAudience(): ProductPeekAudience {
  return { gender: null, confidence: 0, source: 'none', evidence: [], confident: false };
}

/** True when a product URL redirected to a non-product path (collection/home) — the product is likely gone. */
function leftProductPage(requested: string, final: string): boolean {
  try {
    const a = new URL(requested);
    const b = new URL(final);
    if (a.pathname.replace(/\/$/, '') === b.pathname.replace(/\/$/, '')) return false;
    const finalDepth = b.pathname.split('/').filter(Boolean).length;
    const listing = /\/(collections?|c|category|categories|shop|search|s)(\/|$)/i.test(b.pathname) || finalDepth === 0;
    return listing && !/\/products?\//i.test(b.pathname);
  } catch {
    return false;
  }
}

function shortPath(u: string) {
  try {
    const p = new URL(u);
    return `${p.hostname}${p.pathname}`;
  } catch {
    return u;
  }
}

/** Audience from override + URL + scraped text. */
export function resolvePeekAudience(
  url: string,
  layer: ScrapeLayer,
  override: AudienceGender | null | undefined,
  hints?: { title?: string; description?: string },
): ProductPeekAudience {
  if (override) {
    return { gender: override, confidence: 100, source: 'manual', evidence: ['manual choice'], confident: true };
  }
  const inferred = inferAudience({
    url,
    title: [hints?.title, layer.title].filter(Boolean).join(' | '),
    productType: layer.product_category,
    tags: layer.tags,
    breadcrumbs: layer.breadcrumbs,
    description: [hints?.description, layer.description].filter(Boolean).join(' '),
  });
  return {
    gender: inferred.gender,
    confidence: inferred.confidence,
    source: inferred.source,
    evidence: inferred.evidence,
    confident: Boolean(inferred.gender) && inferred.confidence >= AUDIENCE_CONFIDENT_THRESHOLD,
  };
}

async function lookupsFor(
  url: string,
  layer: ScrapeLayer,
  audience: AudienceGender | null,
  hints?: { title?: string; description?: string },
): Promise<ProductPeekLookups | null> {
  try {
    const { enrichment, matched } = await computeProductEnrichment(url, {
      title: [hints?.title, layer.title].filter(Boolean).join(' ') || undefined,
      description: [hints?.description, layer.description, layer.product_category].filter(Boolean).join(' ') || undefined,
      audienceGender: audience ?? undefined,
      storeProductType: layer.product_category || undefined,
    });
    return {
      vendor: enrichment.Vendor ?? '',
      productCategory: enrichment.Type ?? '',
      collection: enrichment.Collection ?? '',
      promptId: matched.promptId,
      variantPresetId: matched.variantPresetId,
      shopifyCategoryGid: matched.shopifyCategoryGid,
      shopifyCategoryName: matched.shopifyCategoryName,
      disclosurePresetId: matched.disclosurePresetId,
    };
  } catch {
    return null;
  }
}

/**
 * Read the competitor page once (Shopify `.json` → HTML tiers), infer audience, run lookups.
 * Never throws: on fetch failure `ok=false` and the audience falls back to URL/hints only.
 */
export async function peekProductUrl(productUrl: string, opts: PeekOptions = {}): Promise<ProductPeek> {
  const url = String(productUrl || '').trim();
  const started = Date.now();
  const key = cacheKey(url, opts);
  if (!opts.fresh) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.peek;
  }
  const hints = { title: opts.titleHint?.trim() || undefined, description: opts.descriptionHint?.trim() || undefined };
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let layer: ScrapeLayer = {};
  let method = 'skipped';
  let ok = false;
  let error: string | undefined;
  let finalUrl: string | undefined;

  if (!/^https?:\/\//i.test(url)) {
    error = 'Invalid URL';
  } else {
    // Tier 0: Shopify product.json (cheap, structured, has product_type + tags).
    const json = await fetchShopifyProductJson(url, { timeoutMs: Math.min(timeoutMs, 6_000) });
    if (json.layer) {
      layer = json.layer;
      method = 'shopify_json';
      ok = true;
    } else {
      const remaining = Math.max(2_500, timeoutMs - (Date.now() - started));
      const html = await scrapeProductUrl(url, { timeoutMs: remaining });
      // The URL heuristic category is a guess, never evidence for audience/lookups.
      layer = html.categoryFromPage ? html.layer : { ...html.layer, product_category: '' };
      method = html.method;
      finalUrl = html.finalUrl;
      ok = html.ok && Boolean(html.layer.title);
      error = html.ok ? (html.layer.title ? undefined : 'Page had no readable title') : html.error;
      if (!html.ok && json.error && json.error !== 'Not a /products/<handle> URL') {
        error = `${error ?? 'Fetch failed'} (json: ${json.error})`;
      }
      if (ok && finalUrl && leftProductPage(url, finalUrl)) {
        ok = false;
        error = `Redirected to ${shortPath(finalUrl)} — product page may be gone`;
      }
    }
  }

  const domainVendor = resolveVendorFromUrl(url);
  if (domainVendor) {
    layer = { ...layer, vendor: domainVendor };
  }

  const audience = resolvePeekAudience(url, layer, opts.audienceOverride, hints);
  const urlUnisex = detectUnisexFromUrl(url) && !opts.audienceOverride;
  const lookups =
    opts.withLookups === false || urlUnisex
      ? null
      : await lookupsFor(url, layer, audience.confident ? audience.gender : null, hints);

  const peek: ProductPeek = {
    ok,
    method,
    error,
    url,
    title: layer.title ?? '',
    description: (layer.description ?? '').slice(0, PEEK_DESCRIPTION_MAX_CHARS),
    productType: layer.product_category ?? '',
    vendor: layer.vendor ?? '',
    tags: (layer.tags ?? []).slice(0, 30),
    breadcrumbs: layer.breadcrumbs ?? [],
    imageUrl: layer.image_url ?? '',
    price: layer.competitor_price ?? '',
    audience,
    lookups,
    fetchedAt: new Date().toISOString(),
    ms: Date.now() - started,
  };
  cache.set(key, { at: Date.now(), peek });
  return peek;
}

/** A peek that was never attempted (time budget exhausted, or row not runnable). */
export function skippedPeek(url: string, reason: string, override?: AudienceGender | null): ProductPeek {
  const audience = resolvePeekAudience(url, {}, override);
  return {
    ok: false,
    method: 'skipped',
    error: reason,
    url,
    title: '',
    description: '',
    productType: '',
    vendor: '',
    tags: [],
    breadcrumbs: [],
    imageUrl: '',
    price: '',
    audience: audience.gender ? audience : emptyAudience(),
    lookups: null,
    fetchedAt: new Date().toISOString(),
    ms: 0,
  };
}

export type PeekManyInput = { key: string; url: string; opts?: PeekOptions };

/**
 * Peek several URLs with bounded concurrency and a wall-clock deadline (route handlers have
 * `maxDuration`). URLs not started before the deadline get a `skipped` peek.
 */
export async function peekMany(
  inputs: PeekManyInput[],
  opts: { concurrency?: number; deadlineMs?: number; timeoutMs?: number } = {},
): Promise<Map<string, ProductPeek>> {
  const out = new Map<string, ProductPeek>();
  const concurrency = Math.max(1, opts.concurrency ?? 6);
  const deadline = Date.now() + (opts.deadlineMs ?? 40_000);
  let next = 0;

  async function worker() {
    while (next < inputs.length) {
      const item = inputs[next++];
      if (Date.now() > deadline) {
        out.set(item.key, skippedPeek(item.url, 'Skipped — time budget used up, re-check to peek', item.opts?.audienceOverride));
        continue;
      }
      const remaining = deadline - Date.now();
      const timeoutMs = Math.max(2_000, Math.min(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS, remaining));
      out.set(item.key, await peekProductUrl(item.url, { ...item.opts, timeoutMs }));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, inputs.length) }, worker));
  return out;
}

/** Testing hook. */
export function clearPeekCache() {
  cache.clear();
}
