import type { ScrapeLayer } from './product-types';

const UA =
  'Mozilla/5.0 (compatible; ShopifyProductAdd/1.0; +https://github.com/Showrav88/shopifydemo)';

function cleanText(t: string) {
  return String(t || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function meta(html: string, prop: string) {
  const re1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`,
    'i',
  );
  const m1 = html.match(re1);
  if (m1) return m1[1];
  const re2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`,
    'i',
  );
  const m2 = html.match(re2);
  return m2 ? m2[1] : '';
}

function extractJsonLd(html: string): unknown[] {
  const out: unknown[] = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    try {
      out.push(JSON.parse(m[1]));
    } catch {
      /* skip */
    }
  }
  return out;
}

function flattenJsonLd(blocks: unknown[]): Record<string, unknown>[] {
  const items: Record<string, unknown>[] = [];
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    const b = block as Record<string, unknown>;
    if (Array.isArray(block)) items.push(...(block as Record<string, unknown>[]));
    else if (b['@graph']) {
      const g = b['@graph'];
      items.push(...(Array.isArray(g) ? g : [g]) as Record<string, unknown>[]);
    } else items.push(b);
  }
  return items;
}

function pickImage(image: unknown, baseUrl: string): string {
  if (!image) return '';
  if (typeof image === 'string') return absolutize(image, baseUrl);
  if (Array.isArray(image)) {
    for (const x of image) {
      const u = pickImage(x, baseUrl);
      if (u) return u;
    }
    return '';
  }
  if (typeof image === 'object' && image) {
    const o = image as Record<string, string>;
    return absolutize(o.url || o.contentUrl || o['@id'] || '', baseUrl);
  }
  return '';
}

function absolutize(url: string, base: string) {
  const u = String(url || '').trim().replace(/&amp;/g, '&');
  if (!u) return '';
  if (u.startsWith('http')) return u;
  if (u.startsWith('//')) return `https:${u}`;
  try {
    return new URL(u, base).href;
  } catch {
    return u;
  }
}

function parseOffers(offers: unknown): { price: string; currency: string } {
  if (!offers) return { price: '', currency: '' };
  const list = Array.isArray(offers) ? offers : [offers];
  for (const o of list) {
    if (!o || typeof o !== 'object') continue;
    const row = o as Record<string, unknown>;
    const price = row.price ?? row.lowPrice ?? row.highPrice ?? '';
    const currency = String(row.priceCurrency || '');
    if (price !== '' && price !== null) return { price: String(price), currency };
  }
  return { price: '', currency: '' };
}

function extractSchemaOrg(html: string, baseUrl: string): ScrapeLayer | null {
  const blocks = flattenJsonLd(extractJsonLd(html));
  for (const item of blocks) {
    const types = item['@type'];
    const typeList = Array.isArray(types) ? types : [types];
    const isProduct = typeList.some((t) => String(t || '').toLowerCase().includes('product'));
    if (!isProduct) continue;
    const { price, currency } = parseOffers(item.offers);
    const brand = item.brand;
    const vendor =
      typeof brand === 'object' && brand && 'name' in (brand as object)
        ? String((brand as { name: string }).name)
        : String(brand || '');
    return {
      title: cleanText(String(item.name || '')),
      description: cleanText(String(item.description || '')),
      image_url: pickImage(item.image, baseUrl),
      competitor_price: price,
      competitor_currency: currency,
      vendor: cleanText(vendor),
      product_category: cleanText(String(item.category || '')),
      sku: String(item.sku || item.mpn || '').trim(),
    };
  }
  return null;
}

function extractOpenGraph(html: string, baseUrl: string): ScrapeLayer {
  return {
    title: cleanText(meta(html, 'og:title') || meta(html, 'twitter:title')),
    description: cleanText(meta(html, 'og:description')),
    image_url: absolutize(meta(html, 'og:image'), baseUrl),
    competitor_price: meta(html, 'product:price:amount'),
    competitor_currency: meta(html, 'product:price:currency'),
  };
}

function extractTitle(html: string) {
  const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return cleanText(m?.[1] || '');
}

function vendorFromHost(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    if (host.includes('mango.com')) return 'Mango';
    if (host.includes('everlane.com')) return 'Everlane';
    if (host.includes('gap.com')) return 'Gap';
    if (host.includes('levi')) return "Levi's";
    if (host.includes('riverisland.com')) return 'River Island';
  } catch {
    /* ignore */
  }
  return '';
}

function inferCategory(url: string, title: string) {
  const blob = `${url} ${title}`.toLowerCase();
  if (blob.includes('/men/') || blob.includes('mens')) {
    if (blob.includes('linen') || blob.includes('shirt')) return 'Men > Shirts > Linen';
    if (blob.includes('jean')) return 'Men > Jeans';
    return 'Men > Shirts';
  }
  if (blob.includes('/women/') || blob.includes('womens')) return 'Women > Clothing';
  return '';
}

function inferCollection(category: string) {
  const c = category.toLowerCase();
  if (c.includes('linen') && c.includes('shirt')) return 'mens-shirts';
  if (c.includes('jean')) return 'mens-jeans';
  return 'mens-shirts';
}

/** HTTP scrape — Tier 1–2 extractors (no browser). */
export async function scrapeProductUrl(productUrl: string): Promise<{
  layer: ScrapeLayer;
  method: string;
  ok: boolean;
  error?: string;
}> {
  const url = String(productUrl || '').trim();
  if (!url.startsWith('http')) {
    return { layer: {}, method: 'none', ok: false, error: 'Invalid URL' };
  }

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
      redirect: 'follow',
      signal: AbortSignal.timeout(18_000),
    });
    if (!res.ok) {
      return {
        layer: { title: extractTitle('') },
        method: 'http',
        ok: false,
        error: `HTTP ${res.status}`,
      };
    }
    const html = await res.text();
    const schema = extractSchemaOrg(html, url);
    const og = extractOpenGraph(html, url);
    const layer: ScrapeLayer = {
      title: schema?.title || og.title || extractTitle(html),
      description: schema?.description || og.description || '',
      image_url: schema?.image_url || og.image_url || '',
      competitor_price: schema?.competitor_price || og.competitor_price || '',
      competitor_currency: schema?.competitor_currency || og.competitor_currency || 'USD',
      vendor: schema?.vendor || vendorFromHost(url),
      product_category: schema?.product_category || inferCategory(url, schema?.title || og.title || ''),
      sku: schema?.sku || '',
    };
    return { layer, method: schema ? 'json_ld' : og.title ? 'open_graph' : 'html_title', ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Fetch failed';
    return { layer: {}, method: 'http_error', ok: false, error: msg };
  }
}

export function mergeScrapeIntoBase(
  base: import('./product-types').ProductRecord,
  layer: ScrapeLayer,
  meta: { method: string; ok: boolean },
): import('./product-types').ProductRecord {
  const category = layer.product_category || base.productCategory;
  return {
    ...base,
    vendor: layer.vendor || base.vendor,
    productCategory: category || base.productCategory,
    collection: inferCollection(category || base.shopifyCategory),
    title: base.title || layer.title || '',
    description: base.description || layer.description || '',
    productImageUrl: base.productImageUrl || layer.image_url || '',
    competitorPrice: layer.competitor_price || base.competitorPrice,
    competitorCurrency: layer.competitor_currency || base.competitorCurrency,
    price: base.price || layer.competitor_price || base.price,
    sourceProductUrl: base.productUrl,
    sourceTitle: layer.title || base.sourceTitle,
    sourceDescription: layer.description || base.sourceDescription,
    scrapeStatus: meta.ok ? 'SCRAPED' : 'SCRAPE_PARTIAL',
    scrapeMethod: meta.method,
    sku: layer.sku || base.sku,
  };
}
