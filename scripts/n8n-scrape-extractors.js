/**
 * Production scrape extractors for n8n Code nodes.
 * Pattern used by e-commerce automation teams:
 *   Tier 1: APIs + Schema.org JSON-LD (highest trust)
 *   Tier 2: OpenGraph / meta product tags
 *   Tier 3: Platform payloads (__NEXT_DATA__, Shopify embed, WooCommerce)
 *   Tier 4: HTML heuristics (images, price patterns)
 *   Tier 5: AI enrichment — gaps only (lowest cost, runs in separate node)
 *
 * Injected into Prepare page for scrape + Apply scraped data via patch script.
 */

/* global module */
const SCRAPE_EXTRACTORS = {};

// ─── helpers ───────────────────────────────────────────────────────────────

SCRAPE_EXTRACTORS.isDirectImageUrl = function isDirectImageUrl(url) {
  const u = String(url || '').trim().replace(/&amp;/g, '&');
  if (!u.startsWith('http')) return false;
  if (/\.html(?:\?|$|#)/i.test(u)) return false;
  if (/\.(jpe?g|png|webp|gif|avif)(\?|$|#)/i.test(u)) return true;
  if (/\/catalog\/product\//i.test(u)) return true;
  if (/\/wp-content\/uploads\//i.test(u)) return true;
  if (/\/media\/catalog\/product\//i.test(u)) return true;
  if (/\/cdn\/shop\//i.test(u)) return true;
  // Scene7 / Lululemon and similar CDNs (no file extension)
  if (/\/is\/image\//i.test(u)) return true;
  if (/images\.(lululemon|scene7)\./i.test(u)) return true;
  if (/media\.mango\.com/i.test(u)) return true;
  if (/scene7\.com/i.test(u)) return true;
  if (/[?&](?:wid|width|hei|height|fmt|format)=/i.test(u) && /\/(?:is\/image|images?)\//i.test(u)) return true;
  return false;
};

SCRAPE_EXTRACTORS.absolutizeUrl = function absolutizeUrl(url, base) {
  const u = String(url || '').trim().replace(/&amp;/g, '&');
  if (!u) return '';
  if (u.startsWith('http')) return u;
  if (u.startsWith('//')) return `https:${u}`;
  try {
    return new URL(u, base).href;
  } catch {
    return u;
  }
};

SCRAPE_EXTRACTORS.cleanText = function cleanText(t) {
  return String(t || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
};

SCRAPE_EXTRACTORS.meta = function meta(html, prop) {
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
  const m1 = html.match(re1);
  if (m1) return m1[1];
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i');
  const m2 = html.match(re2);
  return m2 ? m2[1] : '';
};

SCRAPE_EXTRACTORS.extractJsonLd = function extractJsonLd(html) {
  const out = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    try {
      out.push(JSON.parse(m[1]));
    } catch { /* skip */ }
  }
  return out;
};

SCRAPE_EXTRACTORS.flattenJsonLd = function flattenJsonLd(blocks) {
  const items = [];
  for (const block of blocks) {
    if (!block) continue;
    if (Array.isArray(block)) items.push(...block);
    else if (block['@graph']) items.push(...(Array.isArray(block['@graph']) ? block['@graph'] : [block['@graph']]));
    else items.push(block);
  }
  return items;
};

SCRAPE_EXTRACTORS.isProductType = function isProductType(t) {
  const type = String(t || '').toLowerCase();
  return type.includes('product');
};

SCRAPE_EXTRACTORS.pickImageFromSchema = function pickImageFromSchema(image, baseUrl) {
  if (!image) return '';
  if (typeof image === 'string') return SCRAPE_EXTRACTORS.absolutizeUrl(image, baseUrl);
  if (Array.isArray(image)) {
    for (const x of image) {
      const u = SCRAPE_EXTRACTORS.pickImageFromSchema(x, baseUrl);
      if (u) return u;
    }
    return '';
  }
  if (typeof image === 'object') {
    return SCRAPE_EXTRACTORS.absolutizeUrl(image.url || image.contentUrl || image['@id'] || '', baseUrl);
  }
  return '';
};

SCRAPE_EXTRACTORS.parsePriceOffer = function parsePriceOffer(offers) {
  if (!offers) return { price: '', currency: '' };
  const list = Array.isArray(offers) ? offers : [offers];
  for (const o of list) {
    if (!o || typeof o !== 'object') continue;
    const price = o.price ?? o.lowPrice ?? o.highPrice ?? '';
    const currency = o.priceCurrency || '';
    if (price !== '' && price !== null) {
      return {
        price: SCRAPE_EXTRACTORS.normalizeRetailPriceAmount(String(price)),
        currency,
      };
    }
  }
  return { price: '', currency: '' };
};

// ─── Tier 1: JSON-LD Product ───────────────────────────────────────────────

SCRAPE_EXTRACTORS.extractSchemaOrgProduct = function extractSchemaOrgProduct(html, baseUrl) {
  const blocks = SCRAPE_EXTRACTORS.flattenJsonLd(SCRAPE_EXTRACTORS.extractJsonLd(html));
  for (const item of blocks) {
    if (!item || typeof item !== 'object') continue;
    const types = item['@type'];
    const typeList = Array.isArray(types) ? types : [types];
    if (!typeList.some(SCRAPE_EXTRACTORS.isProductType)) continue;

    const { price, currency } = SCRAPE_EXTRACTORS.parsePriceOffer(item.offers);
    const brand = typeof item.brand === 'object' ? item.brand.name : item.brand;

    return {
      source: 'json_ld',
      confidence: 0.95,
      title: SCRAPE_EXTRACTORS.cleanText(item.name || ''),
      description: SCRAPE_EXTRACTORS.cleanText(item.description || ''),
      image_url: SCRAPE_EXTRACTORS.pickImageFromSchema(item.image, baseUrl),
      competitor_price: price,
      competitor_currency: currency,
      vendor: SCRAPE_EXTRACTORS.cleanText(brand || ''),
      product_category: SCRAPE_EXTRACTORS.cleanText(item.category || ''),
      sku: String(item.sku || item.mpn || '').trim(),
    };
  }
  return null;
};

// ─── Tier 2: OpenGraph + meta product ──────────────────────────────────────

SCRAPE_EXTRACTORS.extractOpenGraph = function extractOpenGraph(html, baseUrl) {
  const title = SCRAPE_EXTRACTORS.meta(html, 'og:title') || SCRAPE_EXTRACTORS.meta(html, 'twitter:title');
  const description = SCRAPE_EXTRACTORS.meta(html, 'og:description') || SCRAPE_EXTRACTORS.meta(html, 'description');
  const image = SCRAPE_EXTRACTORS.meta(html, 'og:image') || SCRAPE_EXTRACTORS.meta(html, 'twitter:image');
  const price = SCRAPE_EXTRACTORS.meta(html, 'product:price:amount') || SCRAPE_EXTRACTORS.meta(html, 'og:price:amount');
  const currency = SCRAPE_EXTRACTORS.meta(html, 'product:price:currency') || SCRAPE_EXTRACTORS.meta(html, 'og:price:currency');

  if (!title && !image && !description) return null;

  return {
    source: 'open_graph',
    confidence: 0.85,
    title: SCRAPE_EXTRACTORS.cleanText(title),
    description: SCRAPE_EXTRACTORS.cleanText(description),
    image_url: SCRAPE_EXTRACTORS.absolutizeUrl(image, baseUrl),
    competitor_price: price ? String(price) : '',
    competitor_currency: currency || '',
    vendor: SCRAPE_EXTRACTORS.cleanText(SCRAPE_EXTRACTORS.meta(html, 'og:site_name')),
    product_category: '',
    sku: '',
  };
};

// ─── Tier 3: Platform payloads ─────────────────────────────────────────────

SCRAPE_EXTRACTORS.extractHtmlTitle = function extractHtmlTitle(html) {
  const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (!m) return '';
  let t = SCRAPE_EXTRACTORS.cleanText(m[1]);
  t = t.replace(/\s*[|\-–]\s*Aarong.*$/i, '');
  t = t.replace(/\.html$/i, '');
  t = t.replace(/[-_]/g, ' ');
  if (/^[a-z0-9\s-]+\.html$/i.test(t) || t.length < 4) return '';
  return t.trim();
};

/** Walk embedded JSON (e.g. Mango __NEXT_DATA__) for color + size variant trees. */
SCRAPE_EXTRACTORS.findColorSizeProduct = function findColorSizeProduct(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 14) return null;
  if (Array.isArray(node.colors) && node.colors.length > 0) {
    const first = node.colors[0];
    if (first && typeof first === 'object' && Array.isArray(first.sizes) && first.sizes.length > 0) {
      return node;
    }
  }
  const values = Array.isArray(node) ? node : Object.values(node);
  for (const child of values) {
    if (child && typeof child === 'object') {
      const found = SCRAPE_EXTRACTORS.findColorSizeProduct(child, depth + 1);
      if (found) return found;
    }
  }
  return null;
};

SCRAPE_EXTRACTORS.parseColorSizeProduct = function parseColorSizeProduct(product) {
  const colors = [];
  const sizes = new Set();
  const variants = [];
  const images = [];

  for (const color of product.colors || []) {
    const colorLabel = SCRAPE_EXTRACTORS.cleanText(color.label || color.name || color.id || '');
    if (colorLabel) colors.push(colorLabel);

    const colorImages = color.images || [];
    for (const img of colorImages) {
      const url = typeof img === 'string' ? img : (img.url || img.src || '');
      if (url) images.push(url);
    }
    if (color.image) images.push(color.image);

    for (const size of color.sizes || []) {
      const sizeLabel = SCRAPE_EXTRACTORS.cleanText(size.label || size.name || size.id || '');
      if (sizeLabel) sizes.add(sizeLabel);
      variants.push({
        size: sizeLabel,
        color: colorLabel,
        length: '',
        sku: String(size.sku || size.id || '').trim(),
        price: String(color.price || size.price || product.price || '').trim(),
      });
    }
  }

  const title = SCRAPE_EXTRACTORS.cleanText(product.name || product.title || product.productName || '');
  const price = String(product.price || product.prices?.price || '').trim();
  const currency = String(product.currency || product.prices?.currency || '').trim();

  return {
    title,
    competitor_price: price,
    competitor_currency: currency,
    vendor: SCRAPE_EXTRACTORS.cleanText(product.brand || product.brandName || 'Mango'),
    colors: [...new Set(colors)],
    sizes: [...sizes],
    variants,
    candidate_images: [...new Set(images)].slice(0, 10),
    image_url: images[0] || '',
  };
};

SCRAPE_EXTRACTORS.extractNextData = function extractNextData(html, baseUrl) {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return null;
  try {
    const data = JSON.parse(m[1]);
    const blob = JSON.stringify(data);

    const colorSizeProduct = SCRAPE_EXTRACTORS.findColorSizeProduct(data);
    if (colorSizeProduct) {
      const parsed = SCRAPE_EXTRACTORS.parseColorSizeProduct(colorSizeProduct);
      if (parsed.title || parsed.variants.length || parsed.candidate_images.length) {
        return {
          source: 'next_data',
          confidence: 0.88,
          title: parsed.title,
          description: '',
          image_url: SCRAPE_EXTRACTORS.absolutizeUrl(parsed.image_url, baseUrl),
          competitor_price: parsed.competitor_price,
          competitor_currency: parsed.competitor_currency,
          vendor: parsed.vendor,
          product_category: '',
          sku: '',
          sizes: parsed.sizes,
          colors: parsed.colors,
          variants: parsed.variants,
          candidate_images: parsed.candidate_images.map((u) => SCRAPE_EXTRACTORS.absolutizeUrl(u, baseUrl)),
        };
      }
    }

    const titlePatterns = [
      /"name"\s*:\s*"([^"\\]{3,200})"/,
      /"title"\s*:\s*"([^"\\]{3,200})"/,
      /"product_name"\s*:\s*"([^"\\]{3,200})"/,
    ];
    let title = '';
    for (const re of titlePatterns) {
      const tm = blob.match(re);
      if (tm && !/\.html$/i.test(tm[1]) && tm[1].length > 3) {
        title = SCRAPE_EXTRACTORS.cleanText(tm[1]);
        break;
      }
    }
    const images = [];
    for (const im of blob.matchAll(/https?:\\\/\\\/[^"\\]+?\.(?:jpe?g|png|webp|gif)(?:\?[^"\\]*)?/gi)) {
      images.push(im[0].replace(/\\\//g, '/'));
    }
    for (const im of blob.matchAll(/https?:\/\/[^"\\]+?\/(?:catalog|media)\/product\/[^"\\]+?\.(?:jpe?g|png|webp|gif)[^"\\]*/gi)) {
      images.push(im[0]);
    }
    for (const im of blob.matchAll(/https?:\/\/media\.mango\.com\/[^"\\]+/gi)) {
      images.push(im[0]);
    }
    const priceM = blob.match(/"price"\s*:\s*"?([0-9]+(?:\.[0-9]{1,2})?)"?/);
    if (!title && images.length === 0) return null;
    return {
      source: 'next_data',
      confidence: 0.8,
      title,
      description: '',
      image_url: images[0] || '',
      competitor_price: priceM ? priceM[1] : '',
      competitor_currency: '',
      vendor: '',
      product_category: '',
      sku: '',
      candidate_images: [...new Set(images)].slice(0, 10),
    };
  } catch {
    return null;
  }
};

SCRAPE_EXTRACTORS.classifyOption = function classifyOption(optionName) {
  const n = String(optionName || '').toLowerCase();
  if (/color|colour|shade|wash|hue/.test(n)) return 'color';
  if (/length|inseam|height|hem/.test(n)) return 'length';
  if (/size|waist|width|uk|us|eu|fit/.test(n)) return 'size';
  return 'other';
};

SCRAPE_EXTRACTORS.splitVariantTitle = function splitVariantTitle(title) {
  const parts = String(title || '').split(/\s*\/\s*/).map((x) => x.trim()).filter(Boolean);
  let size = '';
  let color = '';
  let length = '';

  for (const p of parts) {
    if (/\d+(?:\.\d+)?\s*(?:"|''|inch|\bin\b|inseam)/i.test(p) || /^\d+(?:\.\d+)?"$/.test(p)) {
      length = p;
    } else if (/^(xx?s|xx?l|[0-5]x|xs|s|m|l|xl|xxl|xxxl|one\s*size)$/i.test(p)) {
      size = p;
    } else if (/^\d{2,3}$/.test(p) && Number(p) >= 20 && Number(p) <= 54) {
      size = p;
    } else if (/[a-z]/i.test(p) && !/^\d+(?:\.\d+)?$/.test(p)) {
      color = color ? `${color} / ${p}` : p;
    }
  }

  return { size, color, length };
};

SCRAPE_EXTRACTORS.parseShopifyVariants = function parseShopifyVariants(product) {
  const p = product?.product || product;
  if (!p?.variants?.length) {
    return { variants: [], sizes: [], colors: [], lengths: [] };
  }

  const optionNames = (p.options || []).map((o) => o.name || '');
  const optionKinds = optionNames.map(SCRAPE_EXTRACTORS.classifyOption);

  const variants = [];
  const sizes = new Set();
  const colors = new Set();
  const lengths = new Set();

  for (const v of p.variants) {
    const opts = [v.option1, v.option2, v.option3].filter((x) => x !== null && x !== undefined && x !== '');
    let size = '';
    let color = '';
    let length = '';

    opts.forEach((val, i) => {
      const kind = optionKinds[i] || 'other';
      if (kind === 'color') color = val;
      else if (kind === 'length') length = val;
      else if (kind === 'size') size = val;
    });

    if (!size && !color && !length && v.title) {
      const split = SCRAPE_EXTRACTORS.splitVariantTitle(v.title);
      size = split.size;
      color = split.color;
      length = split.length;
    }

    if (!size && opts.length === 1) size = opts[0];
    if (!color && opts.length === 2 && !length) {
      const split = SCRAPE_EXTRACTORS.splitVariantTitle(v.title || `${opts[0]} / ${opts[1]}`);
      if (split.color) color = split.color;
      if (split.size && !size) size = split.size;
    }

    if (size) sizes.add(size);
    if (color) colors.add(color);
    if (length) lengths.add(length);

    variants.push({
      size,
      color,
      length,
      title: v.title,
      sku: v.sku,
      price: v.price,
      option1: v.option1,
      option2: v.option2,
      option3: v.option3,
    });
  }

  return {
    variants,
    sizes: [...sizes],
    colors: [...colors],
    lengths: [...lengths],
  };
};

/** Colour words used to spot a colour name inside titles, tags, or handles. */
SCRAPE_EXTRACTORS.COLOR_WORDS = [
  'black', 'white', 'ivory', 'cream', 'bone', 'sand', 'stone', 'taupe', 'beige', 'khaki',
  'camel', 'tan', 'brown', 'chocolate', 'espresso', 'rust', 'terracotta', 'orange', 'peach',
  'coral', 'red', 'burgundy', 'wine', 'maroon', 'pink', 'blush', 'rose', 'fuchsia', 'purple',
  'lilac', 'lavender', 'violet', 'navy', 'blue', 'indigo', 'denim', 'chambray', 'teal',
  'turquoise', 'aqua', 'mint', 'sage', 'green', 'olive', 'forest', 'emerald', 'pine',
  'yellow', 'mustard', 'gold', 'silver', 'grey', 'gray', 'charcoal', 'slate', 'heather',
  'natural', 'nude', 'multi',
];

SCRAPE_EXTRACTORS.looksLikeColorName = function looksLikeColorName(text) {
  const t = String(text || '').trim().toLowerCase();
  if (!t || t.length > 40) return false;
  return SCRAPE_EXTRACTORS.COLOR_WORDS.some((w) => new RegExp(`\\b${w}\\b`).test(t));
};

SCRAPE_EXTRACTORS.titleCaseColor = function titleCaseColor(text) {
  return String(text || '')
    .trim()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
};

/**
 * Sites like Everlane sell one colour per product: Shopify options hold Size only and the
 * colour lives in the title (`Sweater | Ponderosa Pine`), tags, or handle. Without this the
 * Colors column stays empty and the Shopify draft loses the colour entirely.
 */
SCRAPE_EXTRACTORS.deriveSingleColor = function deriveSingleColor(product, productUrl) {
  const p = product?.product || product || {};
  const title = String(p.title || '');

  const sepMatch = title.split(/\s+[|–—]\s+/);
  if (sepMatch.length > 1) {
    const tail = SCRAPE_EXTRACTORS.cleanText(sepMatch[sepMatch.length - 1]);
    if (tail && SCRAPE_EXTRACTORS.looksLikeColorName(tail)) {
      return SCRAPE_EXTRACTORS.titleCaseColor(tail);
    }
  }

  const tags = Array.isArray(p.tags)
    ? p.tags
    : String(p.tags || '').split(',');
  for (const rawTag of tags) {
    const tag = SCRAPE_EXTRACTORS.cleanText(rawTag);
    if (!tag || tag.includes(':') || /\d/.test(tag)) continue;
    if (SCRAPE_EXTRACTORS.looksLikeColorName(tag) && tag.split(' ').length <= 3) {
      return SCRAPE_EXTRACTORS.titleCaseColor(tag);
    }
  }

  const handle = String(p.handle || productUrl || '');
  const slug = handle.split('/').pop() || '';
  const words = slug.split('-').filter(Boolean);
  for (let take = 2; take >= 1; take--) {
    const tail = words.slice(-take).join(' ');
    if (tail && SCRAPE_EXTRACTORS.looksLikeColorName(tail)) {
      return SCRAPE_EXTRACTORS.titleCaseColor(tail);
    }
  }

  return '';
};

SCRAPE_EXTRACTORS.normalizeShopifyProduct = function normalizeShopifyProduct(json, baseUrl) {
  const p = json?.product;
  if (!p) return null;
  const v = p.variants?.[0] || {};
  const img = p.images?.[0]?.src || p.image?.src || '';
  const parsed = SCRAPE_EXTRACTORS.parseShopifyVariants(json);
  const allImages = (p.images || []).map((i) => SCRAPE_EXTRACTORS.absolutizeUrl(i.src, baseUrl)).filter(Boolean);

  let colors = parsed.colors;
  let variants = parsed.variants;
  if (colors.length === 0) {
    const derived = SCRAPE_EXTRACTORS.deriveSingleColor(json, baseUrl);
    if (derived) {
      colors = [derived];
      variants = variants.map((variant) => ({ ...variant, color: derived }));
    }
  }

  return {
    source: 'shopify_json',
    confidence: 0.98,
    title: SCRAPE_EXTRACTORS.cleanText(p.title || ''),
    description: SCRAPE_EXTRACTORS.cleanText(p.body_html || ''),
    image_url: SCRAPE_EXTRACTORS.absolutizeUrl(img, baseUrl),
    competitor_price: (() => {
      const fromVariant = SCRAPE_EXTRACTORS.pickCompetitorPriceFromVariants(parsed.variants);
      const head = v.price ? String(v.price) : '';
      const headN = Number(SCRAPE_EXTRACTORS.normalizeRetailPriceAmount(head));
      if (
        fromVariant &&
        (!head ||
          !SCRAPE_EXTRACTORS.isPlausibleRetailMajorPrice(headN) ||
          headN > Number(fromVariant) * 3)
      ) {
        return fromVariant;
      }
      return head ? SCRAPE_EXTRACTORS.normalizeRetailPriceAmount(head) : fromVariant;
    })(),
    competitor_currency: SCRAPE_EXTRACTORS.normalizeCurrency(
      json.currency || p.currency || '',
      baseUrl,
    ),
    vendor: SCRAPE_EXTRACTORS.cleanText(p.vendor || ''),
    product_category: SCRAPE_EXTRACTORS.cleanText(p.product_type || ''),
    sku: String(v.sku || '').trim(),
    sizes: parsed.sizes.length ? parsed.sizes : (p.variants || []).map((x) => x.title).filter(Boolean),
    colors,
    lengths: parsed.lengths,
    variants,
    candidate_images: allImages.slice(0, 10),
  };
};

SCRAPE_EXTRACTORS.shopifyJsonUrl = function shopifyJsonUrl(productUrl) {
  const u = String(productUrl || '').trim();
  if (!u) return '';
  if (u.includes('.json')) return u.split('?')[0];
  if (/\/products\/[^/?#]+/.test(u)) return `${u.replace(/\/$/, '').split('?')[0]}.json`;
  return '';
};

/** When product.json is blocked, many Shopify themes embed product JSON in the page. */
SCRAPE_EXTRACTORS.extractShopifyProductFromHtml = function extractShopifyProductFromHtml(html, baseUrl) {
  const body = String(html || '');
  if (!body) return null;

  const tryNormalize = (data) => {
    const layer = SCRAPE_EXTRACTORS.normalizeShopifyProduct(data, baseUrl);
    if (!layer?.variants?.length && !layer?.title) return null;
    return { ...layer, source: 'shopify_json' };
  };

  for (const m of body.matchAll(
    /<script[^>]*type\s*=\s*["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    const text = m[1].trim();
    if (!text.startsWith('{')) continue;
    try {
      const data = JSON.parse(text);
      if (data?.product?.variants?.length) {
        const layer = tryNormalize(data);
        if (layer) return layer;
      }
      if (data?.variants?.length && (data.title || data.handle)) {
        const layer = tryNormalize({ product: data });
        if (layer) return layer;
      }
    } catch {
      /* next script */
    }
  }

  for (const m of body.matchAll(
    /<script[^>]*id\s*=\s*["'][^"']*Product[^"']*["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    const text = m[1].trim();
    if (!text.startsWith('{')) continue;
    try {
      const data = JSON.parse(text);
      const layer = tryNormalize(data.product ? data : { product: data });
      if (layer) return layer;
    } catch {
      /* continue */
    }
  }

  return null;
};

// ─── Tier 4: Images + price heuristics ─────────────────────────────────────

SCRAPE_EXTRACTORS.extractProductImages = function extractProductImages(html, baseUrl) {
  const candidates = [];
  const seen = new Set();

  function add(url) {
    const u = SCRAPE_EXTRACTORS.absolutizeUrl(url, baseUrl);
    if (!SCRAPE_EXTRACTORS.isDirectImageUrl(u) || seen.has(u)) return;
    seen.add(u);
    candidates.push(u);
  }

  function rank(url) {
    if (/\/catalog\/product\//i.test(url) || /\/media\/catalog\/product\//i.test(url)) return 0;
    if (/\/cdn\/shop\//i.test(url)) return 1;
    if (/\/is\/image\//i.test(url)) return 2;
    if (/\/wp-content\/uploads\//i.test(url)) return 3;
    if (/\/catalog\/category\//i.test(url)) return 9;
    return 5;
  }

  function addFromSrcset(srcset) {
    const entries = String(srcset || '').split(',').map((s) => s.trim()).filter(Boolean);
    const sorted = entries
      .map((entry) => {
        const [url, descriptor] = entry.split(/\s+/);
        const w = descriptor && descriptor.endsWith('w') ? Number(descriptor.replace('w', '')) : 0;
        return { url, w };
      })
      .sort((a, b) => b.w - a.w);
    for (const { url } of sorted) add(url);
  }

  for (const prop of ['og:image', 'twitter:image', 'og:image:url']) {
    add(SCRAPE_EXTRACTORS.meta(html, prop));
  }

  for (const block of SCRAPE_EXTRACTORS.flattenJsonLd(SCRAPE_EXTRACTORS.extractJsonLd(html))) {
    if (!block || typeof block !== 'object') continue;
    add(SCRAPE_EXTRACTORS.pickImageFromSchema(block.image, baseUrl));
  }

  const patterns = [
    /https?:\/\/[^"'\\s<>]+?\/catalog\/product\/[^"'\\s<>]+?\.(?:jpe?g|png|webp|gif)(?:\?[^"'\\s<>]*)?/gi,
    /https?:\/\/[^"'\\s<>]+?\/media\/catalog\/product\/[^"'\\s<>]+?\.(?:jpe?g|png|webp|gif)(?:\?[^"'\\s<>]*)?/gi,
    /https?:\/\/[^"'\\s<>]+?\/wp-content\/uploads\/[^"'\\s<>]+?\.(?:jpe?g|png|webp|gif)(?:\?[^"'\\s<>]*)?/gi,
    /https?:\/\/[^"'\\s<>]+?\/cdn\/shop\/[^"'\\s<>]+?\.(?:jpe?g|png|webp|gif)(?:\?[^"'\\s<>]*)?/gi,
    /https?:\/\/[^"'\\s<>]+?\/is\/image\/[^"'\\s<>]+/gi,
    /https?:\/\/images\.[^"'\\s<>]+?\/[^"'\\s<>]+/gi,
  ];
  for (const re of patterns) {
    for (const m of html.matchAll(re)) add(m[0]);
  }

  const next = SCRAPE_EXTRACTORS.extractNextData(html, baseUrl);
  if (next?.candidate_images) {
    for (const u of next.candidate_images) add(u);
  }

  for (const m of html.matchAll(/(?:srcset|data-srcset)=["']([^"']+)["']/gi)) addFromSrcset(m[1]);
  for (const m of html.matchAll(/<source[^>]+srcset=["']([^"']+)["']/gi)) addFromSrcset(m[1]);
  for (const m of html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) add(m[1]);
  for (const m of html.matchAll(/<img[^>]+data-src=["']([^"']+)["']/gi)) add(m[1]);

  candidates.sort((a, b) => rank(a) - rank(b));
  return candidates;
};

SCRAPE_EXTRACTORS.inferCurrencyFromUrl = function inferCurrencyFromUrl(url) {
  const u = String(url || '').toLowerCase();
  if (/\.co\.uk\b|[?&]currency=gbp|\b\/(uk|gb)\//.test(u)) return 'GBP';
  if (/\.(de|fr|it|es|nl|be|eu)\b|[?&]currency=eur|\b\/eu\//.test(u)) return 'EUR';
  if (/[?&]currency=usd/.test(u)) return 'USD';
  if (/[?&]currency=gbp/.test(u)) return 'GBP';
  if (/[?&]currency=eur/.test(u)) return 'EUR';
  return 'USD';
};

SCRAPE_EXTRACTORS.normalizeCurrency = function normalizeCurrency(raw, url) {
  const c = String(raw || '').trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(c)) return c;
  if (c === '£' || c.includes('GBP')) return 'GBP';
  if (c === '$' || c.includes('USD')) return 'USD';
  if (c === '€' || c.includes('EUR')) return 'EUR';
  return SCRAPE_EXTRACTORS.inferCurrencyFromUrl(url);
};

SCRAPE_EXTRACTORS.trimHtmlForParse = function trimHtmlForParse(html, maxLen = 450000) {
  let body = String(html || '');
  // Keep product payloads; drop analytics / bundle scripts that blow Code node timeouts.
  body = body.replace(
    /<script(?![^>]*\bid\s*=\s*["']__NEXT_DATA__["'])(?![^>]*type\s*=\s*["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>/gi,
    '',
  );
  body = body.replace(/<style[\s\S]*?<\/style>/gi, '');
  body = body.replace(/<!--[\s\S]*?-->/g, '');
  if (body.length > maxLen) body = body.slice(0, maxLen);
  return body;
};

SCRAPE_EXTRACTORS.extractPriceHeuristic = function extractPriceHeuristic(html) {
  const currencyPatterns = [
    { re: /(?:৳|BDT)\s*([0-9][0-9,]{2,}(?:\.[0-9]{1,2})?)/, currency: 'BDT' },
    { re: /([0-9][0-9,]{2,}(?:\.[0-9]{1,2})?)\s*(?:৳|BDT)/, currency: 'BDT' },
    { re: /(?:£|GBP)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/, currency: 'GBP' },
    { re: /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:£|GBP)/, currency: 'GBP' },
    { re: /(?:€|EUR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/, currency: 'EUR' },
    { re: /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:€|EUR)/, currency: 'EUR' },
    { re: /(?:\$|USD)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/, currency: 'USD' },
    { re: /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:\$|USD)/, currency: 'USD' },
  ];
  for (const { re, currency } of currencyPatterns) {
    const m = html.match(re);
    if (m) {
      const price = m[1].replace(/,/g, '');
      const n = Number(price);
      if (!Number.isFinite(n) || n <= 0) continue;
      const min = currency === 'BDT' ? 50 : 1;
      if (n >= min) return { price, currency };
    }
  }
  return { price: '', currency: '' };
};

/** Fast-fashion DTC — JSON-LD garbage above this is usually a bad integer field. */
SCRAPE_EXTRACTORS.APPAREL_PRICE_MAX = 120;

/** Apparel / footwear retail in major currency units (not minor/cents). */
SCRAPE_EXTRACTORS.isPlausibleRetailMajorPrice = function isPlausibleRetailMajorPrice(n) {
  return Number.isFinite(n) && n >= 1 && n <= 5000;
};

SCRAPE_EXTRACTORS.isPlausibleApparelPrice = function isPlausibleApparelPrice(n) {
  return Number.isFinite(n) && n >= 5 && n <= SCRAPE_EXTRACTORS.APPAREL_PRICE_MAX;
};

SCRAPE_EXTRACTORS.normalizeRetailPriceAmount = function normalizeRetailPriceAmount(raw) {
  const s = String(raw ?? '').trim().replace(/,/g, '');
  if (!s) return '';
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return s;
  if (s.includes('.')) return s;

  if (n >= 100) {
    const candidates = [n / 100, n / 1000, n / 10000].filter((x) =>
      SCRAPE_EXTRACTORS.isPlausibleApparelPrice(x),
    );
    if (candidates.length) {
      candidates.sort((a, b) => b - a);
      const pick = candidates[0];
      return String(Math.round(pick * 100) / 100);
    }
    const asMajor = n / 100;
    if (SCRAPE_EXTRACTORS.isPlausibleRetailMajorPrice(asMajor) && asMajor <= 500) {
      return String(Math.round(asMajor * 100) / 100);
    }
  }
  return s;
};

SCRAPE_EXTRACTORS.pickCompetitorPriceFromVariants = function pickCompetitorPriceFromVariants(variants) {
  const nums = [];
  for (const v of variants || []) {
    const raw = String(v.price ?? '').trim().replace(/,/g, '');
    if (!raw) continue;
    let n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) continue;
    if (!raw.includes('.') && n >= 1000) {
      const scaled = n / 100;
      if (SCRAPE_EXTRACTORS.isPlausibleRetailMajorPrice(scaled)) n = scaled;
    }
    if (SCRAPE_EXTRACTORS.isPlausibleRetailMajorPrice(n)) nums.push(n);
  }
  if (!nums.length) return '';
  return String(Math.min(...nums));
};

/**
 * JSON-LD / meta sometimes emit wrong integers; Shopify variant prices are usually trustworthy.
 */
SCRAPE_EXTRACTORS.reconcileCompetitorPrice = function reconcileCompetitorPrice(structured, baseUrl) {
  if (!structured || typeof structured !== 'object') return structured;
  const sources = structured._sources || {};
  let price = SCRAPE_EXTRACTORS.normalizeRetailPriceAmount(structured.competitor_price);
  let currency = structured.competitor_currency || '';
  const variantPrice = SCRAPE_EXTRACTORS.pickCompetitorPriceFromVariants(structured.variants);
  const pNum = Number(price);
  const vNum = Number(variantPrice);

  const priceBad =
    !price ||
    !SCRAPE_EXTRACTORS.isPlausibleRetailMajorPrice(pNum) ||
    pNum > SCRAPE_EXTRACTORS.APPAREL_PRICE_MAX ||
    (variantPrice && vNum > 0 && (pNum > vNum * 3 || pNum < vNum / 3));

  if (variantPrice && priceBad) {
    price = variantPrice;
    sources.competitor_price = `${sources.competitor_price || 'unknown'}+variant_reconcile`;
  }

  const inferredCur = SCRAPE_EXTRACTORS.inferCurrencyFromUrl(baseUrl);
  if (
    price &&
    currency === 'EUR' &&
    inferredCur === 'USD' &&
    Number(price) < 500 &&
    !/\.(de|fr|it|es|nl|be|eu)\b|[?&]currency=eur|\b\/eu\//i.test(String(baseUrl || ''))
  ) {
    currency = 'USD';
    sources.competitor_currency = sources.competitor_currency || 'url_infer';
  }

  structured.competitor_price = price;
  structured.competitor_currency = currency;
  structured._sources = sources;
  return structured;
};

// ─── Merge tiers (production priority stack) ───────────────────────────────

SCRAPE_EXTRACTORS.FIELD_ORDER = [
  'shopify_json',
  'json_ld',
  'open_graph',
  'next_data',
  'heuristic',
];

SCRAPE_EXTRACTORS.mergeExtractions = function mergeExtractions(layers, baseUrl) {
  const byField = {};
  const sources = {};

  function set(field, value, source) {
    if (value === '' || value === null || value === undefined) return;
    if (byField[field] !== undefined && byField[field] !== '') return;
    byField[field] = value;
    sources[field] = source;
  }

  const sorted = [...layers].filter(Boolean).sort(
    (a, b) => SCRAPE_EXTRACTORS.FIELD_ORDER.indexOf(a.source) - SCRAPE_EXTRACTORS.FIELD_ORDER.indexOf(b.source)
  );

  for (const layer of sorted) {
    const src = layer.source;
    set('title', layer.title, src);
    set('description', layer.description, src);
    set('image_url', layer.image_url, src);
    set('competitor_price', layer.competitor_price, src);
    set('competitor_currency', layer.competitor_currency, src);
    set('vendor', layer.vendor, src);
    set('product_category', layer.product_category, src);
    set('sku', layer.sku, src);
    if (layer.sizes?.length) set('sizes', layer.sizes, src);
    if (layer.colors?.length) set('colors', layer.colors, src);
    if (layer.lengths?.length) set('lengths', layer.lengths, src);
    if (layer.variants?.length) set('variants', layer.variants, src);
    if (layer.candidate_images?.length && !byField.candidate_images) {
      byField.candidate_images = layer.candidate_images;
      sources.candidate_images = src;
    }
  }

  return { ...byField, _sources: sources, _confidence: sorted[0]?.confidence || 0 };
};

SCRAPE_EXTRACTORS.buildStructuredProduct = function buildStructuredProduct(html, baseUrl, shopifyLayer) {
  const rawBody = SCRAPE_EXTRACTORS.parseBrowserlessHtml(html) || String(html || '');
  const body = SCRAPE_EXTRACTORS.trimHtmlForParse(rawBody);
  const candidateImages = SCRAPE_EXTRACTORS.extractProductImages(body, baseUrl);
  const priceHint = SCRAPE_EXTRACTORS.extractPriceHeuristic(body);
  const heuristic = {
    source: 'heuristic',
    confidence: 0.5,
    title: SCRAPE_EXTRACTORS.extractHtmlTitle(body),
    description: '',
    image_url: candidateImages[0] || '',
    competitor_price: priceHint.price,
    competitor_currency: priceHint.currency,
    vendor: '',
    product_category: '',
    sku: '',
    candidate_images: candidateImages,
  };

  const structured = SCRAPE_EXTRACTORS.mergeExtractions([
    shopifyLayer,
    SCRAPE_EXTRACTORS.extractSchemaOrgProduct(body, baseUrl),
    SCRAPE_EXTRACTORS.extractOpenGraph(body, baseUrl),
    SCRAPE_EXTRACTORS.extractNextData(body, baseUrl),
    heuristic,
  ], baseUrl);

  if (!structured.candidate_images) structured.candidate_images = candidateImages.slice(0, 10);
  if (!structured.image_url && candidateImages[0]) {
    structured.image_url = candidateImages[0];
    structured._sources.image_url = 'candidate_images';
  }

  if (structured.competitor_price && !structured.competitor_currency) {
    structured.competitor_currency = SCRAPE_EXTRACTORS.inferCurrencyFromUrl(baseUrl);
    structured._sources.competitor_currency = structured._sources.competitor_currency || 'url_infer';
  }
  if (structured.competitor_currency) {
    structured.competitor_currency = SCRAPE_EXTRACTORS.normalizeCurrency(
      structured.competitor_currency,
      baseUrl,
    );
  }

  const reconciled = SCRAPE_EXTRACTORS.reconcileCompetitorPrice(structured, baseUrl);
  const og = SCRAPE_EXTRACTORS.extractOpenGraph(body, baseUrl);
  const ogPrice = SCRAPE_EXTRACTORS.normalizeRetailPriceAmount(og?.competitor_price || '');
  const ogNum = Number(ogPrice);
  const curNum = Number(reconciled.competitor_price);
  if (
    ogPrice &&
    SCRAPE_EXTRACTORS.isPlausibleApparelPrice(ogNum) &&
    (!reconciled.competitor_price ||
      curNum > SCRAPE_EXTRACTORS.APPAREL_PRICE_MAX ||
      (curNum > ogNum * 2 && ogNum >= 5))
  ) {
    reconciled.competitor_price = ogPrice;
    reconciled.competitor_currency =
      og.competitor_currency || reconciled.competitor_currency;
    reconciled._sources = reconciled._sources || {};
    reconciled._sources.competitor_price = 'open_graph+apparel_sanity';
  }
  return reconciled;
};

SCRAPE_EXTRACTORS.pickImageUrl = function pickImageUrl(scraped, row) {
  const ctx = row.scrape_context || {};
  const structured = ctx.structured || {};
  const candidates = [
    structured.image_url,
    scraped?.image_url,
    scraped?.product_image_url,
    ctx.og_image,
    ...(structured.candidate_images || ctx.candidate_images || []),
    row.validated_image_url,
    row['Product image URL'],
  ];
  for (const c of candidates) {
    if (SCRAPE_EXTRACTORS.isDirectImageUrl(c)) return String(c).trim().replace(/&amp;/g, '&');
  }
  return '';
};

// ─── Fetch strategy: HTTP vs Browserless (smart routing) ─────────────────────

/** Domains that almost always need a real browser (bot checks + heavy JS). */
SCRAPE_EXTRACTORS.BROWSER_DOMAINS = [
  'macys.com', 'mango.com', 'express.com', 'nordstrom.com', 'zara.com',
  'hm.com', 'asos.com', 'uniqlo.com', 'gap.com', 'oldnavy.com',
  // Phase 5a — bot-protected targets missing from initial list
  'lululemon.com', 'calvinklein.us', 'calvinklein.com', 'tommy.com',
  'abercrombie.com', 'ralphlauren.com',
];

/** Domains where Shopify .json alone is usually enough — skip browser. */
SCRAPE_EXTRACTORS.SHOPIFY_JSON_DOMAINS = [
  'everlane.com', 'matethelabel.com', 'gymshark.com', 'allbirds.com',
  'colourpop.com', 'brooklinen.com',
  // Phase 5b — Shopify DTC targets from client list
  'skims.com', 'shopdoen.com', 'universalstandard.com', 'tecovas.com',
  'fashionnova.com', 'losangelesapparel.net', 'originusa.com', 'blackhalo.com',
];

SCRAPE_EXTRACTORS.hostname = function hostname(url) {
  try {
    return new URL(String(url || '').trim()).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
};

SCRAPE_EXTRACTORS.isShopifyProductUrl = function isShopifyProductUrl(url) {
  return /\/products\/[^/?#]+/.test(String(url || ''));
};

/**
 * Browserless /unblock returns JSON { content: "<html>..." }.
 * n8n HTTP (text mode) stores that JSON string in data/body — not the HTML itself.
 */
SCRAPE_EXTRACTORS.parseBrowserlessHtml = function parseBrowserlessHtml(raw) {
  function unwrap(payload) {
    if (payload === null || payload === undefined) return '';
    if (typeof payload === 'string') {
      const trimmed = payload.trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          return unwrap(JSON.parse(trimmed));
        } catch {
          return trimmed;
        }
      }
      return trimmed;
    }
    if (typeof payload === 'object') {
      if (typeof payload.content === 'string' && payload.content.trim()) return payload.content;
      if (typeof payload.data === 'string' && payload.data.trim()) return unwrap(payload.data);
      if (typeof payload.body === 'string' && payload.body.trim()) return unwrap(payload.body);
    }
    return '';
  }

  return unwrap(raw);
};

SCRAPE_EXTRACTORS.isBotBlocked = function isBotBlocked(html) {
  const body = String(html || '').toLowerCase();
  if (!body || body.length < 200) return true;
  const signals = [
    'cf-browser-verification', 'cf-challenge', 'checking your browser',
    'just a moment', 'one moment, please', 'access denied',
    'bot-protection', 'imunify360', 'ddos protection', 'captcha',
  ];
  return signals.some((s) => body.includes(s));
};

/**
 * Pick fetch method BEFORE downloading the page.
 * Returns: 'shopify_json' | 'http' | 'browser'
 *
 * - shopify_json: try product.json API first; HTML optional
 * - http: plain HTTP fetch (fast, free) — default for most sites
 * - browser: Browserless/Playwright — only for known hard domains
 */
SCRAPE_EXTRACTORS.isForceBrowser = function isForceBrowser(row) {
  const raw = String(row?.['Force browser'] || row?.force_browser || '').trim();
  return /^(yes|true|1|browser|force)$/i.test(raw);
};

SCRAPE_EXTRACTORS.pickFetchStrategy = function pickFetchStrategy(url, opts = {}) {
  if (opts.forceBrowser || SCRAPE_EXTRACTORS.isForceBrowser(opts.row)) return 'browser';

  const host = SCRAPE_EXTRACTORS.hostname(url);
  const isShopify = SCRAPE_EXTRACTORS.isShopifyProductUrl(url);

  if (SCRAPE_EXTRACTORS.BROWSER_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) {
    return 'browser';
  }

  if (isShopify) {
    if (SCRAPE_EXTRACTORS.SHOPIFY_JSON_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) {
      return 'shopify_json';
    }
    // Unknown Shopify store — HTTP + .json (Fashion Nova blocks .json but try HTTP HTML first)
    return 'http';
  }

  return 'http';
};

/**
 * After HTTP scrape, decide if we should retry with Browserless.
 * Call this in Prepare page when structured data is thin.
 */
SCRAPE_EXTRACTORS.needsBrowserRetry = function needsBrowserRetry(structured, html, url) {
  if (SCRAPE_EXTRACTORS.pickFetchStrategy(url) === 'browser') return false; // already on browser path

  const s = structured || {};
  const hasTitle = Boolean(String(s.title || '').trim());
  const hasImage = Boolean(SCRAPE_EXTRACTORS.isDirectImageUrl(s.image_url));
  const hasPrice = Boolean(String(s.competitor_price || '').trim());
  const hasVariants = Boolean(s.variants?.length || s.sizes?.length);

  // Shopify .json succeeded — no browser needed even if HTML was empty
  if (s._sources?.title === 'shopify_json' || s._sources?.image_url === 'shopify_json') return false;

  // Good enough — no browser needed
  if (hasTitle && hasImage && (hasPrice || hasVariants)) return false;

  if (SCRAPE_EXTRACTORS.isBotBlocked(html)) return true;

  // Thin result from HTTP — retry with browser
  return !hasTitle || !hasImage;
};

SCRAPE_EXTRACTORS.mergeField = function mergeField(structured, ai, key, aiAlts = []) {
  const s = structured?.[key];
  if (s !== undefined && s !== null && String(s).trim() !== '') return s;
  for (const alt of aiAlts) {
    const v = ai?.[alt];
    if (v !== undefined && v !== null && String(v).trim() !== '') return v;
  }
  const v = ai?.[key];
  return v !== undefined && v !== null ? v : '';
};

if (typeof module !== 'undefined') module.exports = SCRAPE_EXTRACTORS;
