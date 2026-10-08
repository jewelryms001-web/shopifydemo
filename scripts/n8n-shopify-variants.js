/**
 * Shopify multi-variant builder — driven by VariantLibrary sheet (any option combo).
 * Priority: scraped variants → manual Sizes/Colors → Option 1/2/3 columns → single variant.
 */

const VARIANTS = {};

/** Shopify REST product create rejects payloads with more than 100 variants. */
VARIANTS.REST_MAX_VARIANTS = 100;

VARIANTS.isInternalSku = function isInternalSku(value) {
  const s = String(value || '').trim().toUpperCase();
  return /^[A-Z0-9]{2,4}-[A-Z0-9]{6}$/.test(s);
};

VARIANTS.detectProfile = function detectProfile(category, explicitProfile) {
  const p = String(explicitProfile || '').trim().toLowerCase();
  if (p) return p;
  const c = String(category || '').toLowerCase();
  if (/shoe|sneaker|boot|footwear|sandal|trainer/.test(c)) return 'footwear_uk';
  if (/jean|trouser|pant|chino/.test(c)) return 'clothing_numeric';
  if (/bag|belt|wallet|scarf|hat|cap|accessory|jewel|watch|sock/.test(c)) return 'one_size';
  if (/dress|shirt|tee|t-shirt|top|jacket|coat|hoodie|sweat|kurta|saree|blouse/.test(c)) return 'clothing_alpha';
  return 'generic';
};

VARIANTS.parseList = function parseList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
  return String(val).split(/[,;|/]+/).map((x) => x.trim()).filter(Boolean);
};

VARIANTS.norm = function norm(v) {
  return String(v || '').trim();
};

VARIANTS.slugPart = function slugPart(v) {
  return String(v || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 12) || 'VAR';
};

VARIANTS.splitCombinedVariant = function splitCombinedVariant(sizeStr) {
  const raw = VARIANTS.norm(sizeStr);
  if (!raw.includes('/')) return { size: raw, color: '', length: '' };
  const parts = raw.split(/\s*\/\s*/).map((x) => x.trim()).filter(Boolean);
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
    } else if (/[a-z]/i.test(p)) {
      color = color ? `${color} / ${p}` : p;
    }
  }
  return { size: size || parts[parts.length - 1] || raw, color, length };
};

VARIANTS.parseScrapedVariants = function parseScrapedVariants(row) {
  const raw = row['Scraped variants'] || row.scraped_variants || '';
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((v) => {
      const sizeRaw = VARIANTS.norm(v.size || v.option1 || v.title || '');
      const hasSlash = sizeRaw.includes('/') && !v.color && !v.length;
      const split = hasSlash ? VARIANTS.splitCombinedVariant(sizeRaw) : null;
      return {
        ...v,
        size: split ? split.size : sizeRaw,
        color: VARIANTS.norm(v.color || v.option2 || (split && split.color) || ''),
        length: VARIANTS.norm(v.length || v.option3 || (split && split.length) || ''),
        option1: VARIANTS.norm(v.option1 || (split ? split.size : sizeRaw)),
        option2: VARIANTS.norm(v.option2 || v.color || (split && split.color) || ''),
        option3: VARIANTS.norm(v.option3 || v.length || (split && split.length) || ''),
      };
    });
  } catch {
    return [];
  }
};

/** User sell-colors picker (Colors column). Limits variant matrix to selected colors only. */
VARIANTS.applySellColors = function applySellColors(options, row) {
  const sell = VARIANTS.parseList(row.Colors || row['Sell colors'] || '');
  if (!sell.length) return options;
  const sellSet = new Set(sell.map((c) => c.toLowerCase()));
  return options.map((opt) => {
    if (!/^colou?r$/i.test(opt.name)) return opt;
    const filtered = opt.values.filter((v) => sellSet.has(String(v).toLowerCase()));
    return { ...opt, values: filtered.length > 0 ? filtered : sell };
  });
};

/** Read Shopify option config from VariantLibrary columns on the product row. */
/** Portal / VariantLibrary columns on the sheet row (fallback when scrape matrix empty). */
VARIANTS.snapshotPortalVariantPreset = function snapshotPortalVariantPreset(row) {
  return {
    variant_preset_id: VARIANTS.norm(row['Variant preset ID'] || row.variant_preset_id || ''),
    variant_profile: VARIANTS.norm(row['Variant profile'] || row.variant_profile || ''),
    option_1: {
      name: VARIANTS.norm(row['Option 1 name'] || ''),
      values: VARIANTS.norm(row['Option 1 values'] || ''),
    },
    option_2: {
      name: VARIANTS.norm(row['Option 2 name'] || ''),
      values: VARIANTS.norm(row['Option 2 values'] || ''),
    },
    option_3: {
      name: VARIANTS.norm(row['Option 3 name'] || ''),
      values: VARIANTS.norm(row['Option 3 values'] || ''),
    },
  };
};

/** Portal sheet + history column value (scrape | portal_preset | none). */
VARIANTS.portalVariantBuildSource = function portalVariantBuildSource(source) {
  if (source === 'scraped') return 'scrape';
  if (source === 'library') return 'portal_preset';
  return 'none';
};

VARIANTS.parseOptionConfig = function parseOptionConfig(row) {
  const options = [];
  for (let i = 1; i <= 3; i++) {
    const name = VARIANTS.norm(row[`Option ${i} name`]);
    const values = VARIANTS.parseList(row[`Option ${i} values`]);
    if (name && values.length > 0) options.push({ name, values });
  }
  return VARIANTS.applySellColors(options, row);
};

/** Legacy Sizes / Colors / Lengths columns merged into named options when Option columns empty. */
VARIANTS.legacyOptionConfig = function legacyOptionConfig(row) {
  const sizes = VARIANTS.parseList(row.Sizes);
  const colors = VARIANTS.parseList(row.Colors);
  const lengths = VARIANTS.parseList(row.Lengths);
  const profile = VARIANTS.norm(row['Variant profile'] || row.variant_profile).toLowerCase();
  const options = [];

  if (sizes.length > 0) {
    const sizeName = /numeric|jean|pant|trouser/.test(profile) ? 'Waist'
      : /footwear|shoe/.test(profile) ? 'UK Size' : 'Size';
    options.push({ name: sizeName, values: sizes });
  }
  if (lengths.length > 0) {
    options.push({ name: 'Length', values: lengths });
  }
  if (colors.length > 0) {
    options.push({ name: 'Color', values: colors });
  }
  return VARIANTS.applySellColors(options, row);
};

VARIANTS.countCombinations = function countCombinations(options) {
  if (!options.length) return 0;
  return options.reduce((acc, o) => acc * Math.max(1, o.values.length), 1);
};

/** Trim preset option values so REST create stays at or under REST_MAX_VARIANTS. */
VARIANTS.capOptionsForRest = function capOptionsForRest(options, max) {
  const limit = max || VARIANTS.REST_MAX_VARIANTS;
  const opts = options.map((o) => ({ name: o.name, values: o.values.slice() }));
  if (VARIANTS.countCombinations(opts) <= limit) {
    return { options: opts, capped: false, variant_cap_note: '' };
  }

  const pickTrimIndex = () => {
    const priority = ['color', 'colour', 'length', 'waist', 'size', 'uk size', 'us size'];
    for (const name of priority) {
      const idx = opts.findIndex((o) => o.name.toLowerCase() === name);
      if (idx >= 0 && opts[idx].values.length > 1) return idx;
    }
    let best = -1;
    for (let i = 0; i < opts.length; i++) {
      if (opts[i].values.length <= 1) continue;
      if (best < 0 || opts[i].values.length > opts[best].values.length) best = i;
    }
    return best;
  };

  while (VARIANTS.countCombinations(opts) > limit) {
    const idx = pickTrimIndex();
    if (idx < 0) break;
    opts[idx].values.pop();
  }

  const note =
    VARIANTS.countCombinations(opts) > limit
      ? `Variant matrix still exceeds ${limit} after cap — use GraphQL create or reduce preset options.`
      : `Trimmed preset options to ${VARIANTS.countCombinations(opts)} variants (Shopify REST max ${limit}).`;

  return {
    options: opts,
    capped: true,
    variant_cap_note: note,
  };
};

VARIANTS.inferUrlColorSlug = function inferUrlColorSlug(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    const c = u.searchParams.get('color') || u.searchParams.get('Colour');
    if (!c) return '';
    return c
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .trim();
  } catch {
    return '';
  }
};

/** Single-colour PDPs (Fashion Nova ?color=, competitor title "in X from"). */
VARIANTS.inferSingleProductColor = function inferSingleProductColor(row) {
  const url = row.source_product_url || row['Product URL'] || row['Source Product URL'] || '';
  const fromUrl = VARIANTS.inferUrlColorSlug(url);
  if (fromUrl) return fromUrl;
  const compTitle = String(row['Source Title'] || row.competitor_title || row.og_title || '').trim();
  const m = compTitle.match(/\bin\s+(.+?)\s+from\b/i);
  if (m) return m[1].trim();
  return '';
};

VARIANTS.applySingleProductColor = function applySingleProductColor(options, row) {
  const single = VARIANTS.inferSingleProductColor(row);
  if (!single) return options;
  const sellColors = VARIANTS.parseList(row.Colors || row['Sell colors'] || '');
  if (sellColors.length > 0) return options;
  return options.map((opt) => {
    if (!/^colou?r$/i.test(opt.name)) return opt;
    // Portal / sheet already narrowed sell colors — do not collapse to URL slug colour.
    if (opt.values.length > 0 && opt.values.length <= 3) return opt;
    const match = opt.values.find((v) => String(v).toLowerCase() === single.toLowerCase());
    return { ...opt, values: match ? [match] : [single] };
  });
};

VARIANTS.cartesian = function cartesian(options) {
  if (!options.length) return [];
  let combos = options[0].values.map((v) => [v]);
  for (let i = 1; i < options.length; i++) {
    const next = [];
    for (const combo of combos) {
      for (const val of options[i].values) {
        next.push([...combo, val]);
      }
    }
    combos = next;
  }
  return combos;
};

VARIANTS.buildRowsFromOptions = function buildRowsFromOptions(options) {
  const combos = VARIANTS.cartesian(options);
  return combos.map((vals) => ({
    options: options.map((opt, i) => ({ name: opt.name, value: vals[i] || '' })),
    option1: vals[0] || '',
    option2: vals[1] || '',
    option3: vals[2] || '',
    price: '',
    sku: '',
    qty: null,
  }));
};

VARIANTS.isSizeToken = function isSizeToken(value) {
  const s = VARIANTS.norm(value);
  if (!s) return false;
  if (/^(xxx?s|xx?s|xs|s|m|l|xl|xx?l|xxx?l|[0-5]x|one\s*size|o\/s)$/i.test(s)) return true;
  if (/^\d{1,2}(\.5)?$/.test(s)) return true;
  if (/^(uk|us|eu)?\s?\d{1,2}$/i.test(s)) return true;
  // Inclusive / extended sizing (Universal Standard, etc.): 4XS_00-0, M_18-20, 2XL_30-32
  if (/^(?:[0-5]?X{0,3}[SL]|XX?S|XX?L|[0-5]XSL)(?:_[\d]+(?:-[\d]+)?(?:-\d+)?|_[\d.-]+)?$/i.test(s)) {
    return true;
  }
  if (/^[SML]_\d/i.test(s)) return true;
  if (/^[0-5]?X{0,2}[SL]_\d/i.test(s)) return true;
  return false;
};

VARIANTS.ensureUniqueOptionNames = function ensureUniqueOptionNames(names, rows) {
  const out = names.slice();
  const used = new Set();
  for (let i = 0; i < out.length; i++) {
    const key = `option${i + 1}`;
    const values = rows
      .map((r) =>
        VARIANTS.norm(
          r[key] || (i === 0 ? r.size : i === 1 ? r.color : r.length),
        ),
      )
      .filter(Boolean);
    let n = out[i] || `Option ${i + 1}`;
    if (used.has(n)) {
      if (values.length > 0 && values.every(VARIANTS.isSizeToken)) n = 'Size';
      else if (values.length > 0 && values.every((v) => !VARIANTS.isLengthToken(v))) n = 'Color';
      else n = `Option ${i + 1}`;
    }
    if (used.has(n) && values.every(VARIANTS.isSizeToken)) {
      n = i === 0 ? 'Size' : `Size ${i + 1}`;
    }
    let bump = 2;
    while (used.has(n)) {
      n = `Option ${i + 1}${bump > 2 ? ` (${bump})` : ''}`;
      bump += 1;
    }
    out[i] = n;
    used.add(n);
  }
  return out;
};

VARIANTS.isLengthToken = function isLengthToken(value) {
  const s = VARIANTS.norm(value);
  // Word-boundary only — bare "inch" matched inside colour names like "Chinchilla".
  return (
    /(inseam|"|''|\b(?:inch|inches|in)\b|regular|petite|tall|\blong\b|\bshort\b)/i.test(s) &&
    !VARIANTS.isSizeToken(s)
  );
};

/** Name Shopify options from scraped values so drafts read Size / Color, not Option 1 / 2. */
VARIANTS.inferScrapedOptionNames = function inferScrapedOptionNames(rows) {
  const names = ['Option 1', 'Option 2', 'Option 3'];
  if (!rows.length) return names;

  for (let i = 0; i < 3; i++) {
    const key = `option${i + 1}`;
    const values = rows
      .map((r) => VARIANTS.norm(r[key] || (i === 0 ? r.size : i === 1 ? r.color : r.length)))
      .filter(Boolean);
    if (values.length === 0) continue;
    if (values.every(VARIANTS.isSizeToken)) names[i] = 'Size';
    else if (values.some(VARIANTS.isLengthToken)) names[i] = 'Length';
    else names[i] = 'Color';
  }

  if (names.filter((n) => n === 'Size').length > 1) {
    const first = names.indexOf('Size');
    names.forEach((n, i) => {
      if (n === 'Size' && i !== first) names[i] = `Option ${i + 1}`;
    });
  }
  return VARIANTS.ensureUniqueOptionNames(names, rows);
};

VARIANTS.buildVariantRows = function buildVariantRows(row) {
  const scraped = VARIANTS.parseScrapedVariants(row);
  const rows = [];

  if (scraped.length > 0) {
    const optionNames = VARIANTS.inferScrapedOptionNames(scraped);
    // Sites that sell one colour per product (Everlane, etc.) scrape sizes only. Keep the
    // single real colour from the sheet instead of dropping colour from the Shopify draft.
    const scrapedHasColor = scraped.some((v) => VARIANTS.norm(v.color || v.option2 || ''));
    const sheetColors = VARIANTS.parseList(row.Colors || row['Sell colors'] || '');
    const singleColor = !scrapedHasColor && sheetColors.length === 1 ? sheetColors[0] : '';
    if (singleColor) optionNames[1] = 'Color';
    for (const v of scraped) {
      const o1 = VARIANTS.norm(v.option1 || v.size || '');
      const o2 = VARIANTS.norm(v.option2 || v.color || '') || singleColor;
      const o3 = VARIANTS.norm(v.option3 || v.length || '');
      if (!o1 && !o2 && !o3) continue;
      const vals = [o1, o2, o3];
      rows.push({
        options: vals
          .map((val, i) => (val ? { name: optionNames[i] || `Option ${i + 1}`, value: val } : null))
          .filter(Boolean),
        option1: o1,
        option2: o2,
        option3: o3,
        price: v.price ?? v.competitor_price ?? '',
        sku: VARIANTS.isInternalSku(v.sku) ? VARIANTS.norm(v.sku) : '',
        qty: v.inventory ?? v.inventory_quantity ?? v.stock ?? null,
      });
    }
    if (rows.length > 0) {
      return { rows, used_library: false, source: 'scraped', scrapedOptionNames: optionNames };
    }
    // Scrape wrote [] or unusable JSON — keep VariantLibrary / portal Option columns.
  }

  let optionConfig = VARIANTS.parseOptionConfig(row);
  if (optionConfig.length === 0) {
    optionConfig = VARIANTS.legacyOptionConfig(row);
  }
  if (optionConfig.length > 0) {
    let config = VARIANTS.applySingleProductColor(optionConfig, row);
    const cap = VARIANTS.capOptionsForRest(config);
    config = cap.options;
    return {
      rows: VARIANTS.buildRowsFromOptions(config),
      used_library: true,
      source: 'library',
      optionConfig: config,
      variant_capped: cap.capped,
      variant_cap_note: cap.variant_cap_note,
    };
  }

  return { rows: [], used_library: false, source: 'none' };
};

VARIANTS.variantSku = function variantSku(baseSku, parts, index) {
  const base = VARIANTS.norm(baseSku) || 'SKU';
  const slugParts = [base];
  for (const p of parts) {
    if (p && p !== 'One Size') slugParts.push(VARIANTS.slugPart(p));
  }
  if (slugParts.length === 1) slugParts.push(`V${index + 1}`);
  return slugParts.join('-').slice(0, 50);
};

VARIANTS.resolvePrice = function resolvePrice(row) {
  const sheet = row['Price'] ?? row['Variant Price'] ?? row.validated_price;
  if (sheet !== null && sheet !== undefined && String(sheet).trim() !== '') {
    const n = Number(String(sheet).replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(n) && n > 0) return n.toFixed(2);
  }
  const comp = row['Competitor price'] ?? row.competitor_price;
  if (comp !== null && comp !== undefined && String(comp).trim() !== '') {
    const n = Number(String(comp).replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(n) && n > 0) return n.toFixed(2);
  }
  return '0.00';
};

/**
 * Stock on every variant. Sheet "Inventory quantity" is that number, not a total to split.
 * Empty cell → 5. 0 is real (draft with no stock). Competitor variant stock is ignored.
 */
VARIANTS.qtyEachVariant = function qtyEachVariant(row) {
  const raw = row['Inventory quantity'] ?? row['Variant Inventory Qty'];
  if (raw !== '' && raw !== null && raw !== undefined) {
    const n = Number(String(raw).replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(n) && n >= 0) return Math.floor(n);
  }
  const validated = row.validated_inventory;
  if (validated !== '' && validated !== null && validated !== undefined) {
    const n = Number(validated);
    if (!Number.isNaN(n) && n > 0) return Math.floor(n);
  }
  return 5;
};

VARIANTS.resolveInventory = function resolveInventory(row) {
  return VARIANTS.qtyEachVariant(row);
};

VARIANTS.buildShopifyPayload = function buildShopifyPayload(row, listing) {
  const profileKey = VARIANTS.detectProfile(
    row.validated_category || row['Product category'] || '',
    row['Variant profile'] || row.variant_profile,
  );
  const scrapeVariantRowCount = VARIANTS.parseScrapedVariants(row).length;
  const portalVariantPreset = VARIANTS.snapshotPortalVariantPreset(row);
  const {
    rows,
    used_library,
    optionConfig,
    source,
    scrapedOptionNames,
    variant_capped,
    variant_cap_note,
  } = VARIANTS.buildVariantRows(row);
  const variantBuildSource = VARIANTS.portalVariantBuildSource(source);

  let workingRows = rows;
  if (workingRows.length > VARIANTS.REST_MAX_VARIANTS) {
    workingRows = workingRows.slice(0, VARIANTS.REST_MAX_VARIANTS);
  }

  const sellPrice = VARIANTS.resolvePrice(row);
  const eachQty = VARIANTS.qtyEachVariant(row);
  const baseSku = VARIANTS.isInternalSku(row.validated_sku)
    ? VARIANTS.norm(row.validated_sku)
    : VARIANTS.isInternalSku(row.processing_sku)
      ? VARIANTS.norm(row.processing_sku)
      : '';
  const vendor = row.Vendor || row.validated_vendor || '';
  const sheetCategory = String(row['Product category'] || row.Type || '').trim();
  const validated = String(row.validated_category || '').trim();
  const productType =
    (sheetCategory.includes('>') ? sheetCategory : '') ||
    (validated.includes('>') ? validated : '') ||
    validated ||
    sheetCategory ||
    listing.collection ||
    '';

  if (workingRows.length === 0) {
    return {
      multi_variant: false,
      variant_count: 1,
      variant_profile: profileKey,
      variant_source: source,
      variant_build_source: variantBuildSource,
      scrape_variant_row_count: scrapeVariantRowCount,
      portal_variant_preset: portalVariantPreset,
      used_library: false,
      shopify_payload: {
        product: {
          title: listing.title,
          body_html: listing.description_html,
          vendor,
          product_type: productType,
          tags: listing.tags,
          status: 'draft',
          variants: [{
            price: sellPrice,
            sku: baseSku,
            inventory_management: 'shopify',
            inventory_quantity: 0,
          }],
        },
      },
      inventory_updates: [{ sku: baseSku, inventory_quantity: eachQty }],
    };
  }

  const config =
    source === 'scraped' && scrapedOptionNames
      ? scrapedOptionNames.map((name) => ({ name, values: [] }))
      : optionConfig && optionConfig.length
        ? optionConfig
        : workingRows[0].options.map((o, i) => ({ name: o.name || `Option ${i + 1}`, values: [] }));

  const optionNames = config.length
    ? config.map((o) => o.name)
    : ['Option 1', 'Option 2', 'Option 3'].filter((_, i) => workingRows.some((r) => {
      const v = [r.option1, r.option2, r.option3][i];
      return Boolean(v);
    }));

  const valueSets = optionNames.map(() => new Set());
  const shopifyVariants = [];
  const inventoryUpdates = [];

  workingRows.forEach((r, i) => {
    const vals = [r.option1, r.option2, r.option3];
    const variant = {
      price: sellPrice,
      sku: r.sku || VARIANTS.variantSku(baseSku, vals.filter(Boolean), i),
      inventory_management: 'shopify',
      inventory_quantity: 0,
    };

    optionNames.forEach((name, idx) => {
      const val = vals[idx];
      if (val) {
        valueSets[idx].add(val);
        variant[`option${idx + 1}`] = val;
      }
    });

    shopifyVariants.push(variant);
    inventoryUpdates.push({
      sku: variant.sku,
      option1: variant.option1,
      option2: variant.option2,
      option3: variant.option3,
      inventory_quantity: eachQty,
    });
  });

  const product = {
    title: listing.title,
    body_html: listing.description_html,
    vendor,
    product_type: productType,
    tags: listing.tags,
    status: 'draft',
    variants: shopifyVariants,
  };

  const shopifyOptions = optionNames
    .map((name, idx) => ({ name, values: [...valueSets[idx]] }))
    .filter((o) => o.values.length > 0);

  if (shopifyOptions.length > 0) {
    product.options = shopifyOptions;
  }

  const sliced = rows.length > VARIANTS.REST_MAX_VARIANTS;

  return {
    multi_variant: shopifyVariants.length > 1,
    variant_count: shopifyVariants.length,
    variant_profile: profileKey,
    variant_preset: row['Variant preset ID'] || row.variant_preset_id || '',
    variant_source: source,
    variant_build_source: variantBuildSource,
    scrape_variant_row_count: scrapeVariantRowCount,
    portal_variant_preset: portalVariantPreset,
    used_library: Boolean(used_library),
    variant_capped: Boolean(variant_capped || sliced),
    variant_cap_note: variant_cap_note || (sliced
      ? `Used first ${VARIANTS.REST_MAX_VARIANTS} of ${rows.length} scraped variants (REST limit).`
      : ''),
    shopify_payload: { product },
    inventory_updates: inventoryUpdates,
  };
};

if (typeof module !== 'undefined') module.exports = VARIANTS;
