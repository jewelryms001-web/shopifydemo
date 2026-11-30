/** Shared URL audience detection (portal UI + lookup enrich). */

export type AudienceGender = 'men' | 'women' | 'kids';
export type AudienceChoice = 'auto' | AudienceGender | 'unisex';

/**
 * Audience signals in the URL path or product handle (not the full query string).
 * Examples that must match:
 * - `/collections/women-dresses/...` (LA Apparel — `women-dresses`, not `/women/`)
 * - `/products/womens-vintage-...` (Tecovas — `womens-` in handle)
 * - Everlane short handles: `/products/f-…` (women), `/products/m-…` (men)
 * Order: women before men so `/women-…` never hits men rules.
 */
export function detectGenderFromUrl(url: string): AudienceGender | null {
  const raw = String(url || '').trim().toLowerCase();
  let path = raw;
  try {
    path = new URL(raw).pathname.toLowerCase();
  } catch {
    /* use full string */
  }
  // Path + full URL so `…/products/womens-foo` still matches handle when path is only `/products/womens-foo`.
  const u = `${path} ${raw}`;

  if (
    /\/women(?:\/|[-_])/.test(u) ||
    /\/womens(?:\/|[-_])/.test(u) ||
    /(?:^|[/?#&])womens[-_]/.test(u) ||
    /\/mujer(?:\/|[-_])/.test(u) ||
    /\/products\/f-/i.test(path)
  ) {
    return 'women';
  }
  if (
    /\/men(?:\/|[-_])/.test(u) ||
    /\/mens(?:\/|[-_])/.test(u) ||
    /(?:^|[/?#&])mens[-_]/.test(u) ||
    /-mens-/.test(u) ||
    /\/hombre(?:\/|[-_])/.test(u) ||
    /\/products\/m-/i.test(path)
  ) {
    return 'men';
  }
  if (
    /\/kids(?:\/|[-_])/.test(u) ||
    /\/boys(?:\/|[-_])/.test(u) ||
    /\/girls(?:\/|[-_])/.test(u) ||
    /\/children(?:\/|[-_])/.test(u)
  ) {
    return 'kids';
  }
  return null;
}

/** Collection or product path is explicitly unisex (portal still runs as Men or Women after manual pick). */
export function detectUnisexFromUrl(url: string): boolean {
  const raw = String(url || '').trim().toLowerCase();
  let path = raw;
  try {
    path = new URL(raw).pathname.toLowerCase();
  } catch {
    /* use full string */
  }
  const u = `${path} ${raw}`;
  return /\/unisex(?:\/|[-_])|(?:^|[/?#])unisex[-_]/.test(u);
}

export function isGenderAmbiguous(url: string): boolean {
  return detectGenderFromUrl(url) === null;
}

export function parseAudienceGender(value: unknown): AudienceGender | null {
  const v = String(value || '').trim().toLowerCase();
  if (v === 'men' || v === 'women' || v === 'kids') return v;
  return null;
}

export function parseAudienceChoice(value: unknown): AudienceChoice {
  const v = String(value || '').trim().toLowerCase();
  if (v === 'auto') return 'auto';
  if (v === 'unisex') return 'unisex';
  const g = parseAudienceGender(v);
  return g ?? 'auto';
}

/** Men / Women / Kids, or an explicit Unisex pick (batch dropdown). Not inferred from the page. */
export type RunAudience = AudienceGender | 'unisex';

export function parseRunAudience(value: unknown): RunAudience | null {
  const v = String(value || '').trim().toLowerCase();
  if (v === 'unisex') return 'unisex';
  return parseAudienceGender(v);
}

/* ───────────── Text-based inference (page title / product type / tags / description) ───────────── */

export type AudienceInferenceSource = 'url' | 'text' | 'manual' | 'none';

export type AudienceInference = {
  gender: AudienceGender | null;
  /** 0–100. `>= AUDIENCE_CONFIDENT_THRESHOLD` means the portal may run without a manual pick. */
  confidence: number;
  source: AudienceInferenceSource;
  /** Human-readable hits, e.g. `title: "women's"`, `product_type: "Mens Jackets"`. */
  evidence: string[];
  /** Raw scores — handy for the admin preview. */
  scores: Record<AudienceGender, number>;
};

/** Below this the Product tab / batch asks the user to pick Men / Women / Kids. */
export const AUDIENCE_CONFIDENT_THRESHOLD = 70;

/** Explicit audience words — a single hit is enough. `\bmen` never matches inside "women". */
const STRONG: Record<AudienceGender, RegExp> = {
  women: /\b(women'?s?|woman'?s?|womens?wear|ladies|lady'?s?|female|femme|mujer(?:es)?|damen|for her)\b/gi,
  men: /\b(men'?s?|man'?s?|menswear|gentlemen|gents?|male|hombre|herren|for him)\b/gi,
  // No bare "baby" / "junior": "baby tee" and "juniors" are women's categories, "baby pink" is a colour.
  kids: /\b(kids?|children|childrens?|child|toddlers?|infants?|boys?|girls?|youth|ni[nñ][oa]s?|baby (?:boy|girl|clothes|clothing|romper|onesie|bodysuit|grow))\b/gi,
};

/** Garment words that lean one way — only a weak hint (a "dress shirt" is not a dress). */
const WEAK: Record<AudienceGender, RegExp> = {
  women: /\b(bra|bras|bralette|bikini|skirt|skirts|blouse|maternity|bodysuit|romper|corset|camisole|thong|maxi dress|midi dress|mini dress|sundress|high[- ]waisted)\b/gi,
  men: /\b(boxers?|boxer briefs?|jockstrap|tuxedo|necktie|beard)\b/gi,
  kids: /\b(school uniform|onesie|nappy|diaper)\b/gi,
};

/**
 * Unisex is not a fourth portal audience (lookups + sheet still use Men / Women / Kids).
 * When this matches title/tags/description, confidence is capped below AUDIENCE_CONFIDENT_THRESHOLD
 * so Auto never runs without a manual pick — avoids forcing unisex into the wrong gender rules.
 */
const UNISEX = /\b(unisex|gender[- ]neutral|for (?:everyone|all)|all genders)\b/i;

type TextField = { name: string; text: string | undefined; weight: number; weak?: boolean };

function countMatches(re: RegExp, text: string): string[] {
  re.lastIndex = 0;
  const hits: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    hits.push(m[1] ?? m[0]);
    if (hits.length >= 6) break;
  }
  return hits;
}

/**
 * Infer audience from scraped text. Weights: url & title & product_type & tags are strong (3 per
 * explicit hit, max 2 hits per field), description low (1 per hit) so a title "Women's" still
 * wins over a description that says "borrowed from the men's closet", garment words weak (1).
 * Confidence reflects both strength and how contested the result is; ties → `gender: null`.
 */
export function inferAudience(input: {
  url?: string;
  title?: string;
  productType?: string;
  tags?: string[] | string;
  description?: string;
  breadcrumbs?: string[] | string;
}): AudienceInference {
  const scores: Record<AudienceGender, number> = { men: 0, women: 0, kids: 0 };
  const evidence: string[] = [];
  if (input.url && detectUnisexFromUrl(input.url)) {
    return {
      gender: null,
      confidence: 0,
      source: 'none',
      evidence: [
        'url: unisex path — blank fits both; pick Men or Women (tags often list both and are ignored here)',
      ],
      scores,
    };
  }
  const urlGender = input.url ? detectGenderFromUrl(input.url) : null;
  if (urlGender) {
    scores[urlGender] += 3;
    evidence.push(`url: ${urlGender} in path`);
  }

  const tags = Array.isArray(input.tags) ? input.tags.join(' , ') : input.tags;
  const crumbs = Array.isArray(input.breadcrumbs) ? input.breadcrumbs.join(' > ') : input.breadcrumbs;
  const fields: TextField[] = [
    { name: 'title', text: input.title, weight: 3 },
    { name: 'product_type', text: input.productType, weight: 3 },
    { name: 'breadcrumbs', text: crumbs, weight: 3 },
    { name: 'tags', text: tags, weight: 3 },
    { name: 'description', text: input.description?.slice(0, 1200), weight: 1 },
  ];

  let unisex = false;
  for (const f of fields) {
    const text = String(f.text ?? '').trim();
    if (!text) continue;
    if (UNISEX.test(text)) unisex = true;
    for (const g of ['women', 'men', 'kids'] as AudienceGender[]) {
      const strong = countMatches(STRONG[g], text);
      if (strong.length) {
        // Cap per field so a tag-happy store cannot outvote the title.
        scores[g] += Math.min(strong.length, 2) * f.weight;
        evidence.push(`${f.name}: "${strong[0]}"${strong.length > 1 ? ` ×${strong.length}` : ''} → ${g}`);
      }
      if (f.name === 'title' || f.name === 'product_type') {
        const weak = countMatches(WEAK[g], text);
        if (weak.length) {
          scores[g] += 1;
          evidence.push(`${f.name}: "${weak[0]}" (weak) → ${g}`);
        }
      }
    }
  }

  const ranked = (Object.entries(scores) as [AudienceGender, number][]).sort((a, b) => b[1] - a[1]);
  const [winner, s] = ranked[0];
  const r = ranked[1][1];

  if (s === 0) {
    return { gender: null, confidence: 0, source: 'none', evidence, scores };
  }
  if (s === r) {
    evidence.push(`tie between ${ranked[0][0]} and ${ranked[1][0]}`);
    return { gender: null, confidence: 0, source: 'text', scores, evidence };
  }

  let confidence: number;
  if (s >= 3) {
    confidence = r === 0 ? 90 : Math.round(50 + 40 * ((s - r) / s));
    if (s >= 6 && r === 0) confidence = 95;
  } else {
    confidence = r === 0 ? 55 : 40;
  }
  if (unisex) {
    confidence = Math.min(confidence, 60);
    evidence.push('mentions unisex');
  }
  const onlyUrl = urlGender === winner && s === 3 && evidence.length === 1;
  return {
    gender: winner,
    confidence,
    source: onlyUrl ? 'url' : 'text',
    evidence,
    scores,
  };
}

/** Convenience: text-only guess (no URL signal). */
export function detectGenderFromText(text: string): AudienceInference {
  return inferAudience({ title: text });
}

export function resolveLookupGender(
  url: string,
  choice: AudienceChoice,
): {
  lookupGender: AudienceGender | null;
  detectedFromUrl: AudienceGender | null;
  ambiguous: boolean;
  canRun: boolean;
  audienceSource: 'url' | 'manual' | 'unset';
  message?: string;
} {
  const detectedFromUrl = detectGenderFromUrl(url);
  if (choice === 'unisex') {
    return {
      lookupGender: null,
      detectedFromUrl,
      ambiguous: true,
      canRun: true,
      audienceSource: 'manual',
      message:
        'Unisex listing — the engine peeks the page for Men/Women KMS routing and writes Target audience: Unisex.',
    };
  }
  if (choice !== 'auto') {
    return {
      lookupGender: choice,
      detectedFromUrl,
      ambiguous: false,
      canRun: true,
      audienceSource: 'manual',
    };
  }
  if (detectUnisexFromUrl(url)) {
    return {
      lookupGender: null,
      detectedFromUrl: null,
      ambiguous: true,
      canRun: false,
      audienceSource: 'unset',
      message:
        'Unisex URL (e.g. /collections/unisex-…). Pick Men or Women for this run — we do not auto-guess on unisex paths.',
    };
  }
  if (detectedFromUrl) {
    return {
      lookupGender: detectedFromUrl,
      detectedFromUrl,
      ambiguous: false,
      canRun: true,
      audienceSource: 'url',
    };
  }
  return {
    lookupGender: null,
    detectedFromUrl: null,
    ambiguous: true,
    canRun: false,
    audienceSource: 'unset',
    message:
      'This URL has no audience path (e.g. /women/, /mens-, Everlane f-/m- slug). Choose Men, Women, or Kids before Run.',
  };
}
