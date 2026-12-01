/** Everlane short product slug segments (f-swtr, m-btm, womens-*-midi-skirt). */

import type { AudienceGender } from './audience-gender';

export type EverlaneSlugHint = {
  product_type: string;
  variant_profile: string;
  collection_handle: string;
  /** Tokens we matched in the URL (for preview highlighting). */
  slugTokens: string[];
  reason: string;
  /** Extra QA instructions appended to sweater/outerwear prompt descriptions. */
  copyFacts?: string[];
};

function everlaneOuterwearProductType(
  gender: 'women' | 'men',
  slug: string,
  sourceTitle = '',
): string {
  const hay = `${slug} ${sourceTitle}`.toLowerCase();
  if (slug.includes('puff') || /\bpuffer\b/.test(hay) || hay.includes('everpuff')) {
    return gender === 'women'
      ? 'Women > Outerwear > Puffer Jacket'
      : 'Men > Outerwear > Puffer Jacket';
  }
  if (hay.includes('blazer')) {
    return gender === 'women' ? 'Women > Outerwear > Blazer' : 'Men > Outerwear > Blazer';
  }
  if (hay.includes('field jacket') || slug.includes('field-jacket')) {
    return gender === 'women' ? 'Women > Outerwear > Jacket' : 'Men > Outerwear > Jacket';
  }
  return gender === 'women' ? 'Women > Outerwear > Jacket' : 'Men > Outerwear > Jacket';
}

function everlaneOuterwearCopyFacts(slug: string, sourceTitle = ''): string[] {
  const hay = `${slug} ${sourceTitle}`.toLowerCase();
  const facts: string[] = [];
  const isBlazer = hay.includes('blazer');
  if (isBlazer) {
    facts.push(
      'Blazer (tencel, wool, herringbone, double-breasted): title and body must stay blazer/structured jacket — paraphrase lapels, button stance, lining, pockets, fabric hand.',
      'FORBIDDEN verbatim Everlane blazer copy: reuse of source title word chains (e.g. “Double-Breasted Blazer in Light Gray Stripes”), pipe-colour title pattern, 4+ consecutive words from Source Title (FAIL_COPY).',
      'Use a new title spine: material + blazer + closure + colour — not the PDP title order.',
    );
  }
  const isLiner = slug.includes('long-liner') || /(?:^|-)liner(?:-|$)/.test(slug) || /\blong liner\b/.test(hay);
  if (isLiner) {
    facts.push(
      'ReNew long liner is a lightweight recycled nylon jacket/liner layer — NOT a t-shirt, NOT “crew neck long tee”.',
      'Title must reference liner or lightweight jacket; mention ReNew/recycled insulation when factual.',
    );
  }
  const isPuff =
    slug.includes('puff') || /\bpuffer\b/.test(hay) || hay.includes('everpuff');
  if (isPuff) {
    facts.push(
      'Puffer/down jacket: title, tags, and body must say puffer/padded/insulated/down when factual — never default to linen blazer, stretch linen, or sport-jacket-only wording.',
    );
    if (slug.includes('puff-sht') || /\bshort puffer\b/.test(hay)) {
      facts.push('Short/cropped puffer — mention hip-length or short silhouette; not a long coat.');
    }
    facts.push(
      'Paraphrase construction facts only: dual zip+snap front, ribbed or elastic inner cuffs, hood and hem drawcords, detachable hood with hidden snaps, high funnel neck, snapped welt pockets, recycled shell, PFC-free water-repellent finish, high-fill down insulation — new sentence order and verbs.',
    );
    facts.push(
      'FORBIDDEN verbatim Everlane puffer copy: hold in heat, concealed snaps revealing, clean funnel neck, snap-close welt pockets, lofty warmth, EverPuff, Cloud Short Puffer, pipe-colour title pattern.',
    );
  }
  facts.push('No 6+ consecutive words from Source Title or Source Description (FAIL_COPY threshold).');
  return facts;
}

function withOuterwearCopyFacts<T extends EverlaneSlugHint>(
  hint: T,
  slug: string,
  sourceTitle?: string,
): T {
  const isOtwr =
    /(?:^|-)otwr(?:-|$)/.test(slug) || /^f-otwr/.test(slug) || /^m-otwr/.test(slug);
  const isReadableOuterwear =
    slug.includes('blazer') ||
    slug.includes('long-liner') ||
    /(?:^|-)liner(?:-|$)/.test(slug);
  if (!isOtwr && !isReadableOuterwear) {
    return hint;
  }
  const copyFacts = everlaneOuterwearCopyFacts(slug, sourceTitle);
  return copyFacts.length ? { ...hint, copyFacts } : hint;
}

function everlaneHenleyCopyFacts(slug: string, sourceTitle = ''): string[] {
  const hay = `${slug} ${sourceTitle}`.toLowerCase();
  const facts: string[] = [
    'Henley knit top (hnly / rag-hen slug or “henley” in title): title and body must say henley — button placket, rib or Supima/organic rib when factual.',
    'FORBIDDEN: “crew neck tee”, “long sleeve t-shirt”, or plain tee copy when the scrape is a henley with placket.',
    'FORBIDDEN title word “blouse” — use henley, rib henley top, or knit top (QA accuracy fails blouse on raglan henleys).',
    'QA accuracy checklist: body must name three-quarter raglan sleeves AND a multi-button front placket (e.g. six-button) when source has them — separate sentences, paraphrased.',
    'Match sleeve length (long sleeve, three-quarter raglan) and neckline (mock neck, curved trim) from source — do not collapse to generic jersey tee.',
    'No 6+ consecutive words from Source Title or Source Description (FAIL_COPY threshold).',
    'FAIL_COPY guard: do not mirror the competitor sentence order (mock neck → slim fit → raglan sleeves → button placket). Spread facts across new sentences with different verbs — not "features a stylish mock neckline" after "gives this henley a little extra height".',
  ];
  if (hay.includes('raglan')) {
    facts.push(
      'Raglan henley: mention raglan sleeves and placket length (e.g. six-button) when factual — paraphrase; never copy six consecutive words from the raglan/placket clause.',
      'FORBIDDEN verbatim clause from source: "three-quarter raglan sleeves and a six-button placket" (and any run of 7+ words matching that clause). Write sleeves and placket in separate sentences — e.g. "raglan-set sleeves to the elbow" in one sentence and "a six-button front placket" in another, with different adjectives/verbs between them.',
      'FORBIDDEN one-sentence stack: mock neckline + slim fit + three-quarter raglan + six-button placket — spread across at least three sentences; avoid "features a stylish mock neckline" after "gives this henley".',
    );
  }
  if (hay.includes('rib') || slug.includes('prb') || slug.includes('crb')) {
    facts.push(
      'Rib henley / Effortless Rib (crb slug): name rib organic / ribbed knit when factual; title may say rib henley but must not replay "Effortless Rib Raglan Henley" word order from Source Title.',
    );
  }
  if (hay.includes('luxe rib') || slug.includes('prb-hnly')) {
    facts.push(
      'HARD FAIL title: never use the contiguous phrase "Luxe Rib Henley" — drop "Luxe" from title; restructure (e.g. "Supima Rib Knit Henley — Cashmere Blue").',
      'FORBIDDEN title clones: "Luxe Rib Henley in {colour}" or any title keeping Luxe + Rib + Henley + colour in source order — restructure (e.g. "Supima Rib Henley Top — Cashmere Blue").',
    );
  }
  if (hay.includes('mock') || hay.includes('neckline')) {
    facts.push(
      'Mock neckline henley: say mock neck or mock neckline once — do not stack mock neckline + slim cut + raglan + placket in the same clause order as the scrape.',
    );
  }
  return facts;
}

function withHenleyCopyFacts<T extends EverlaneSlugHint>(hint: T, slug: string, sourceTitle?: string): T {
  const copyFacts = everlaneHenleyCopyFacts(slug, sourceTitle);
  return { ...hint, copyFacts };
}

function isEverlaneHenleySlug(slug: string, sourceTitle = ''): boolean {
  const hay = `${slug} ${sourceTitle}`.toLowerCase();
  return (
    /(?:^|-)hnly(?:-|$)/.test(slug) ||
    /(?:^|-)rag-hen(?:-|$)/.test(slug) ||
    /\bhenley\b/.test(hay)
  );
}

function everlaneSweaterCopyFacts(slug: string, sourceTitle = ''): string[] {
  const hay = `${slug} ${sourceTitle}`.toLowerCase();
  const facts: string[] = [];
  const isCardigan =
    /(?:^|-)cdgn(?:-|$)/.test(slug) ||
    (/\bcardigan\b/.test(hay) && !/\bcrew\s*neck\b.*\bcardigan\b/.test(hay));
  if (isCardigan) {
    facts.push(
      'Button cardigan (cdgn slug or cardigan in title): title must say cardigan — cropped/boxy/raglan/crew-neckline as scraped; NOT “crew sweater” or pullover.',
      'Material from source only (alpaca, wool, cashmere) — never swap alpaca for cashmere.',
      'FAIL_COPY guard: title must not reorder source nouns only (e.g. avoid "Cropped Alpaca Cardigan with Ribbed Texture in …" when source is "Ribbed Cropped Cardigan in Alpaca"). Lead with colour or fit in a new structure; title Jaccard under 45%.',
      'No 6+ consecutive words from Source Title or Description. Body: reorganize fit, length, raglan, and rib facts — do not mirror the competitor sentence order.',
    );
    if (/(?:^|-)rag(?:-|$)/.test(slug) || hay.includes('raglan')) {
      facts.push(
        'Raglan alpaca/boxy cardigan (rag token): title must keep ribbed when source says Ribbed — do NOT invent stripe; FORBIDDEN "Heathered Amber … Cardigan in … Alpaca" noun-reorder of "Ribbed Cropped Cardigan in Alpaca".',
        'FORBIDDEN body chains: pairs a boxy fit with a cropped length, hits at the high hip, grazes the top of mid-rise, mid-rise pants, Raglan sleeves give the shoulders — spread fit, length, and sleeve construction across new sentences.',
        'Avoid filler SEO words (stylish, perfect for layering) when they stack with copied fit phrases.',
      );
    }
  }
  if (/(?:^|-)apc(?:-|$)/.test(slug) || (hay.includes('alpaca') && !hay.includes('cashmere'))) {
    facts.push('Alpaca from slug/title: name alpaca in title and body — do not replace with cashmere.');
  }
  if (/(?:^|-)ecm(?:-|$)/.test(slug) || hay.includes('cashmere')) {
    facts.push(
      'Everlane slug/token ecm or title cashmere: keep cashmere in title, body, and tags — do not shrink to generic knit only.',
    );
  }
  const halfZip =
    /(?:^|-)hzip(?:-|$)/.test(slug) ||
    hay.includes('half-zip') ||
    hay.includes('half zip');
  const fullZip =
    /(?:^|-)fzip(?:-|$)/.test(slug) ||
    hay.includes('full zip') ||
    hay.includes('full-zip') ||
    hay.includes('fullzip');
  const crew =
    !isCardigan &&
    ((/(?:^|-)cr(?:-|$)/.test(slug) &&
      !/(?:^|-)cdgn(?:-|$)/.test(slug) &&
      !/(?:^|-)apc(?:-|$)/.test(slug)) ||
      (hay.includes('crew') && !hay.includes('cardigan') && !halfZip && !fullZip));
  const merinoOnly =
    (hay.includes('merino') || hay.includes('luxe merino')) &&
    !/(?:^|-)ecm(?:-|$)/.test(slug) &&
    !hay.includes('cashmere');
  if (halfZip || hay.includes('half-zip sweater')) {
    facts.push(
      'Half-zip knit (hzip slug or “Half-Zip” in title): use half-zip / zip-neck wording — NOT full-zip, NOT cashmere unless ecm slug or source says cashmere.',
    );
    if (merinoOnly) {
      facts.push(
        'Luxe Merino / merino wool from scrape — name merino or wool in title, tags, and body; oversized or relaxed fit when stated; cropped length when stated.',
      );
    }
  } else if (fullZip) {
    facts.push('Full-zip knit: cardigan or zip-front wording is allowed when factual.');
    const everydayCotton =
      /(?:^|-)cty(?:-|$)/.test(slug) || hay.includes('everyday cotton');
    if (everydayCotton) {
      facts.push(
        'Everyday Cotton line (cty slug): factual certified organic cotton in body — do not copy the phrase "Everyday Cotton" as marketing text.',
        'FORBIDDEN title spines like "The Full-Zip Sweater in … | …" or noun-reorder titles such as "Cropped Cotton Full-Zip Sweater in {colour}". Lead with colour, rib knit, or zip-front (e.g. "Cabernet Rib Knit with Full Zip and Cropped Hem").',
        'FORBIDDEN story sentences from source: best-selling Half Zip, full zip version, iconic rib stitch texture, two-way separating zipper — write separate short facts for zip, rib texture, cropped length, and high collar.',
      );
    }
  } else if (crew) {
    facts.push(
      'Crew-neck pullover (cr slug or crew in title): forbidden — cardigan in title, tags, or description unless source explicitly says cardigan.',
    );
  }
  if (/(?:^|-)ls(?:-|$)/.test(slug) || hay.includes('long sleeve') || hay.includes('long-sleeve')) {
    facts.push('Long sleeve — match sleeve length in title and image alt.');
  }
  if (slug.includes('obstrip') || hay.includes('stripe')) {
    facts.push('Striped pattern — mention stripe/striped when factual from scrape or slug.');
  }
  if (slug.includes('slim') || /(?:^|-)slm(?:-|$)/.test(slug)) {
    facts.push('Slim fit silhouette — paraphrase slim fit; do not copy Everlane marketing phrases.');
  }
  if (slug.includes('boxy') || hay.includes('boxy crew')) {
    facts.push(
      'Boxy crew sweater: title must mention boxy/relaxed fit and crew neck — do not mirror "The Boxy Crew in Cashmere | {colour}" title spine.',
      'If source has "Did You Know?" / GRS / Good Cashmere Standard: at most ONE vague sustainability sentence (e.g. recycled and responsibly sourced fibres) — do NOT name GRS, Good Cashmere Standard®, or "certified recycled cashmere" in listing copy (FAIL_COPY).',
    );
  }
  if (
    hay.includes('grs') ||
    hay.includes('good cashmere') ||
    hay.includes('recycled cashmere') ||
    hay.includes('did you know')
  ) {
    facts.push(
      'Everlane sustainability block: FORBIDDEN certification strings and trademark chains from source — no "GRS-certified", "Good Cashmere Standard", or "recycled cashmere and … certified cashmere" in title/tags/body. One plain sentence on lower-impact or recycled fibres only.',
      'FAIL_COPY if body contains GRS, Good Cashmere Standard®, or "certified recycled cashmere" — omit all certification names; say recycled cashmere blend once without trademarks.',
      'FORBIDDEN 6+ consecutive words from the "Did You Know?" paragraph; do not echo "unique blend" or "lower environmental footprint" as a copied phrase chain.',
    );
  }
  facts.push(
    'FORBIDDEN verbatim Everlane sweater copy: best-selling, doubled neckline, thoughtful construction, pass it down, wear it forever, our softest.',
  );
  facts.push('No 6+ consecutive words from Source Title or Source Description (FAIL_COPY threshold).');
  return facts;
}

function isEverlaneSweaterSlug(slug: string, sourceTitle = ''): boolean {
  const hay = `${slug} ${sourceTitle}`.toLowerCase();
  return (
    /(?:^|-)swtr(?:-|$)/.test(slug) ||
    /^f-swtr/.test(slug) ||
    /^m-swtr/.test(slug) ||
    /(?:^|-)sweater(?:-|$)/.test(slug) ||
    (hay.includes('crew') && hay.includes('sweater')) ||
    slug.includes('boxy-crew')
  );
}

function withSweaterCopyFacts<T extends EverlaneSlugHint>(hint: T, slug: string, sourceTitle?: string): T {
  if (!isEverlaneSweaterSlug(slug, sourceTitle)) {
    return hint;
  }
  const copyFacts = everlaneSweaterCopyFacts(slug, sourceTitle);
  return copyFacts.length ? { ...hint, copyFacts } : hint;
}

function everlaneHoodieCopyFacts(slug: string, sourceTitle = ''): string[] {
  const hay = `${slug} ${sourceTitle}`.toLowerCase();
  const facts = [
    'Do not mirror Everlane title pattern "Product Name | Color" — use a new structure (e.g. lead with colour + garment type).',
    'FORBIDDEN high-overlap title phrases from source: Luxe Fleece, Full-Zip Hoodie, Off Duty, Twill Terry, pipe-colour split title.',
    'No 6+ consecutive words from Source Title or Source Description (FAIL_COPY / title Jaccard).',
  ];
  if (/\bfull[- ]?zip\b/.test(hay) || hay.includes('fullzip')) {
    facts.push('Full-zip: say zip-front hoodie when factual; do not copy "Luxe Fleece" marketing line.');
  }
  return facts;
}

function withHoodieCopyFacts<T extends EverlaneSlugHint>(hint: T, slug: string, sourceTitle?: string): T {
  const copyFacts = everlaneHoodieCopyFacts(slug, sourceTitle);
  return { ...hint, copyFacts: [...(hint.copyFacts ?? []), ...copyFacts] };
}

function everlaneBottomsCopyFacts(slug: string, sourceTitle = ''): string[] {
  const hay = `${slug} ${sourceTitle}`.toLowerCase();
  const facts: string[] = [
    'No 6+ consecutive words from Source Title or Source Description (FAIL_COPY). Keep title Jaccard overlap well under 50% — change word order; use trousers/pants interchangeably when accurate.',
    'Do not mirror Everlane pipe-colour title pattern or lift multi-word chains from the scrape title.',
  ];
  if (
    hay.includes('garment-dyed') ||
    hay.includes('garment dyed') ||
    slug.includes('evry-pnt') ||
    hay.includes('everywhere pant')
  ) {
    facts.push(
      'Garment-dyed / Everywhere pant: title must reflect trousers or pants with leg shape (straight, wide, ankle) and colour — not a renamed style line "Everywhere" or "Anywhere" from source.',
      'Colour from scrape (e.g. Graphite) — do not invent Black when source colour is Graphite or Iron.',
      'Mention ankle-length silhouette, darts, and garment-dyed or washed finish when factual — new verbs; FORBIDDEN 5+ word runs "soft, washed feel" or "soft, washed texture" (paraphrase as broken-in hand-feel or eased fabric).',
      'QA ≥90 accuracy: match product type (trousers/pants) and fabric story to Source Description — do not swap in unrelated fit marketing.',
    );
  }
  if (hay.includes('barrel') || slug.includes('barrel-pant')) {
    facts.push(
      'Barrel-leg pant: paraphrase curved leg and rise — forbidden near-copy titles like "Barrel-Leg Trousers in Black Organic Cotton".',
      'FORBIDDEN waistband sentence from source: pull-on waistband with elastic at the back plus button-and-zip — split into two facts with new verbs.',
      'FORBIDDEN pocket list order: front angled pockets and back welt pockets — mention pockets in different order or merge into one phrase without 6+ consecutive words.',
    );
  }
  if (
    /(?:^|-)pnt(?:-|$)/.test(slug) ||
    /(?:^|-)btm(?:-|$)/.test(slug) ||
    /^[fm]-btm/.test(slug)
  ) {
    facts.push(
      'Everlane bottoms codes (f-btm / btm = bottom, pnt = pant): stay on trousers/pants QA — fit names (everyday, utility, barrel) in fresh wording.',
    );
  }
  if (hay.includes('sateen') || hay.includes('organic cotton')) {
    facts.push('Organic cotton / sateen twill: mention fabric once in rephrased sentences, not copied PDP clauses.');
  }
  return facts;
}

function withBottomsCopyFacts<T extends EverlaneSlugHint>(hint: T, slug: string, sourceTitle?: string): T {
  const copyFacts = everlaneBottomsCopyFacts(slug, sourceTitle);
  return copyFacts.length ? { ...hint, copyFacts } : hint;
}

function everlaneLinenShirtCopyFacts(sourceTitle = ''): string[] {
  const hay = sourceTitle.toLowerCase();
  const facts = [
    'Everlane linen short-sleeve: mens-shirt QA. FORBIDDEN title leads from source: "The Classic Short-Sleeve Shirt in Linen", opening with "Classic" or "Classic Breathable Linen".',
    'Use a new structure (e.g. "Relaxed European Linen Button-Down — Short Sleeves" or "Blue and White Linen Short-Sleeve Shirt") — not the pipe-colour Everlane pattern.',
    'Pattern rule: unless Source Title or Source Description says stripe, check, or plaid, do NOT use "striped" or "stripe design" in title or body — treat "White / Blue" as a two-tone colourway. Image analysis must not override scrape on pattern.',
    'Paraphrase body: no 5-word phrases from "naturally breathable", "short-sleeve linen button down", "classic warm-weather choice".',
    'FORBIDDEN title mirrors: "Breezy Linen Short-Sleeve Shirt in {colour}", "Linen Short-Sleeve Shirt in White" — same noun stack as "The Classic Short-Sleeve Shirt in Linen".',
    'Do not open description with "This short-sleeve shirt crafted from linen" or "light and airy feel" when source already says breathable linen / warm-weather.',
    'No 6+ consecutive words from Source Title or Source Description (FAIL_COPY / title Jaccard ≥45%).',
  ];
  if (/\bstripe\b/.test(hay) || /\bcheck\b/.test(hay)) {
    facts.push('Stripe/check variant: say stripe or check when factual; still do not copy the full source title.');
  }
  return facts;
}

function everlanePoplinShirtCopyFacts(sourceTitle = ''): string[] {
  const hay = sourceTitle.toLowerCase();
  const facts = [
    'Everlane washed / organic cotton poplin shirt: mens-shirt QA — title and body must say poplin or cotton poplin when source does; FORBIDDEN chambray, oxford, or linen unless source says those words.',
    'FORBIDDEN inventing vertical stripes or chambray from image when source title says poplin and colours only (e.g. Mazarine Blue / Optic White) — describe colourway without wrong fabric type.',
    'Mention standard fit, chest pocket, washed or broken-in hand when factual — paraphrase; no 5-word runs from "soft, washed feel" or "100/2 organic cotton poplin".',
    'Do not mirror "Washed Poplin Shirt | {colours}" title spine — reorder (e.g. "Easy-Wear Organic Poplin Shirt — Blue and White").',
    'No 6+ consecutive words from Source Title or Source Description (FAIL_COPY).',
  ];
  if (hay.includes('organic cotton') || hay.includes('poplin')) {
    facts.push('Source cites organic cotton poplin — name organic cotton poplin once in body; do not downgrade to generic lightweight cotton only.');
  }
  return facts;
}

function isEverlaneFlannelSlug(slug: string, sourceTitle = ''): boolean {
  const t = (sourceTitle || '').toLowerCase();
  return (
    /\bflannel\b/.test(slug) ||
    slug.includes('fla-btn') ||
    /-fla-/.test(slug) ||
    /\bflannel\b/.test(t)
  );
}

function everlaneFlannelShirtCopyFacts(sourceTitle = '', slug = ''): string[] {
  const hay = `${sourceTitle}`.toLowerCase();
  const facts = [
    'Everlane flannel woven shirt (f-btdn-fla-* women, m-btdn fla-btn men): use womens-shirt-qa90 or mens-shirt-qa90. Source title is often "Flannel Shirt | colours" — do NOT stack "flannel" + "organic cotton" + hue as the title spine (FAIL_COPY).',
    'FORBIDDEN titles like "Chic Organic Cotton Flannel Shirt in Birch and Black", "Comfortable Brown Brushed Flannel Shirt", or any title that keeps both distinctive source words "brushed" and "flannel" together.',
    'Prefer e.g. "Soft-Touch Two-Tone Cotton Shirt with Stand Neck" or "Long-Sleeve Brushed Weave Shirt — Birch and Black"; colour only from Colors/image.',
    'Paraphrase body: no 5-word runs from "soft on both sides", "brushed on both sides", "super-soft comfortable feel", "wear it over a tee with jeans and boots".',
    'No 6+ consecutive words from Source Title or Source Description (FAIL_COPY threshold).',
  ];
  if (
    /^f-btdn-fla/.test(slug) ||
    hay.includes('stand collar') ||
    hay.includes('stand-collar') ||
    hay.includes('double-brush') ||
    hay.includes('certified organic')
  ) {
    facts.push(
      'Women\'s stand-collar flannel: FORBIDDEN verbatim marketing chain — "seasonal staple gets an upgrade", "stand collar for a more elevated take", "100% certified organic cotton", "double-brushed, so it\'s even softer against your skin", "Complete with button cuffs and closure".',
      'Paraphrase once each: funnel or band neck, two-sided brushing, GOTS-style organic cotton, barrel cuffs, button-through front — new sentence order only. Do not use filler adjectives "chic" or "elegant" unless source says them.',
    );
  }
  return facts;
}

function withFlannelCopyFacts<T extends EverlaneSlugHint>(
  hint: T,
  sourceTitle?: string,
  slug = '',
): T {
  const copyFacts = everlaneFlannelShirtCopyFacts(sourceTitle, slug);
  return copyFacts.length ? { ...hint, copyFacts } : hint;
}

function productSlug(url: string): string {
  const u = url.toLowerCase();
  const i = u.indexOf('/products/');
  if (i < 0) return u;
  return u.slice(i + '/products/'.length).split('?')[0].split('#')[0];
}

/**
 * Curated Everlane slug → Shopify collection / product_type.
 * Runs before generic keyword tables so short codes beat broad words (e.g. "top").
 */
export function resolveEverlaneSlugHints(
  url: string,
  lookupGender: AudienceGender | null,
  sourceTitle?: string,
): EverlaneSlugHint | null {
  const u = url.toLowerCase();
  if (!u.includes('everlane.com')) return null;
  const slug = productSlug(url);
  const women =
    lookupGender === 'women' ||
    slug.startsWith('womens-') ||
    slug.startsWith('f-') ||
    /^f-/.test(slug);
  const men =
    !women &&
    (lookupGender === 'men' || slug.startsWith('mens-') || slug.startsWith('m-') || /^m-/.test(slug));

  const tok = (t: string) => ({ slugTokens: [t], reason: `Everlane slug “${t}”` });

  if (women) {
    if (/(?:^|-)midi-skirt(?:-|$)/.test(slug) || /(?:^|-)skirt(?:-|$)/.test(slug)) {
      return {
        ...tok('skirt'),
        product_type: 'Women > Skirts > Midi',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-bottoms',
        reason: 'Everlane skirt slug → womens-bottoms (not tops/dresses)',
      };
    }
    if (/(?:^|-)dress(?:-|$)/.test(slug) || slug.includes('shirtdress')) {
      return {
        ...tok('dress'),
        product_type: 'Women > Dresses > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-dresses',
      };
    }
    if (/\b(bra|hipster|intimates)\b/.test(slug) || slug.includes('invisible-bra')) {
      return {
        ...tok('intimates'),
        product_type: 'Women > Intimates > Bra',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-intimates',
      };
    }
    if (/(?:^|-)tank(?:-|$)/.test(slug)) {
      return {
        ...tok('tank'),
        product_type: 'Women > Tops > T-Shirt',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-tees',
        reason: 'Everlane tank slug → womens-tees (beats Sweaters store type)',
      };
    }
    if (slug.includes('caftan')) {
      return {
        ...tok('caftan'),
        product_type: 'Women > Tops > Shirt',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-tops',
        reason: 'Everlane caftan top → womens-tops (not knit sweater)',
      };
    }
    if (
      /\blinen\b/.test(slug) &&
      /\bshirt\b/.test(slug) &&
      !slug.includes('short-sleeve') &&
      !slug.includes('ss-')
    ) {
      return {
        ...tok('shirt'),
        product_type: 'Women > Shirts > Linen',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-shirts',
        reason: 'Everlane womens linen shirt slug',
        copyFacts: everlaneLinenShirtCopyFacts(sourceTitle),
      };
    }
    if (slug.includes('blazer')) {
      return withOuterwearCopyFacts(
        {
          ...tok('blazer'),
          product_type: everlaneOuterwearProductType('women', slug, sourceTitle),
          variant_profile: 'clothing_alpha',
          collection_handle: 'womens-outerwear',
          reason: 'Everlane womens blazer slug',
        },
        slug,
        sourceTitle,
      );
    }
    if (slug.includes('long-liner') || /(?:^|-)liner(?:-|$)/.test(slug)) {
      return withOuterwearCopyFacts(
        {
          ...tok('liner'),
          product_type: 'Women > Outerwear > Jacket',
          variant_profile: 'clothing_alpha',
          collection_handle: 'womens-outerwear',
          reason: 'Everlane long liner jacket (not tee)',
        },
        slug,
        sourceTitle,
      );
    }
    if (
      (/(?:^|-)jkt(?:-|$)/.test(slug) || slug.includes('-jkt-')) &&
      (slug.startsWith('f-') || slug.includes('swtr'))
    ) {
      return {
        ...tok('jkt'),
        product_type: 'Women > Outerwear > Jacket',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-outerwear',
        reason: 'Everlane f-swtr-*-jkt-* jacket beats swtr',
      };
    }
    if (isEverlaneSweaterSlug(slug, sourceTitle)) {
      const token =
        /(?:^|-)swtr(?:-|$)/.test(slug) || /^f-swtr/.test(slug) ? 'swtr' : 'sweater';
      return withSweaterCopyFacts(
        {
          ...tok(token),
          product_type: 'Women > Tops > Sweater',
          variant_profile: 'clothing_alpha',
          collection_handle: 'womens-sweaters',
          reason:
            token === 'swtr'
              ? 'Everlane slug “swtr”'
              : 'Everlane readable sweater slug (womens-*-sweater) → womens-sweaters',
        },
        slug,
        sourceTitle,
      );
    }
    if (/^f-drs/.test(slug) || /(?:^|-)drs(?:-|$)/.test(slug)) {
      return {
        ...tok('drs'),
        product_type: 'Women > Dresses > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-dresses',
      };
    }
    if (/^f-otwr/.test(slug) || /(?:^|-)otwr(?:-|$)/.test(slug)) {
      return withOuterwearCopyFacts(
        {
          ...tok(slug.includes('puff') ? 'puff' : 'otwr'),
          product_type: everlaneOuterwearProductType('women', slug, sourceTitle),
          variant_profile: 'clothing_alpha',
          collection_handle: 'womens-outerwear',
          reason: slug.includes('puff')
            ? 'Everlane f-otwr puff → puffer jacket'
            : 'Everlane f-otwr → womens-outerwear',
        },
        slug,
        sourceTitle,
      );
    }
    if (isEverlaneHenleySlug(slug, sourceTitle)) {
      const token = /(?:^|-)hnly(?:-|$)/.test(slug)
        ? 'hnly'
        : /(?:^|-)rag-hen(?:-|$)/.test(slug)
          ? 'rag-hen'
          : 'henley';
      return withHenleyCopyFacts(
        {
          ...tok(token),
          product_type: 'Women > Tops > Shirt',
          variant_profile: 'clothing_alpha',
          collection_handle: 'womens-tops',
          reason: 'Everlane henley slug/title → womens-tops (not plain tee)',
        },
        slug,
        sourceTitle,
      );
    }
    if (/^f-btm/.test(slug) || /(?:^|-)btm(?:-|$)/.test(slug)) {
      const jean = /(?:^|-)jean(?:-|$)/.test(slug);
      const pantToken = /(?:^|-)pnt(?:-|$)/.test(slug);
      return withBottomsCopyFacts(
        {
          ...tok(pantToken ? 'pnt' : 'btm'),
          product_type: jean ? 'Women > Jeans > Straight' : 'Women > Pants > Casual',
          variant_profile: jean ? 'clothing_numeric' : 'clothing_alpha',
          collection_handle: 'womens-bottoms',
          reason: pantToken
            ? 'Everlane f-btm + pnt (pant) → womens-bottoms'
            : 'Everlane f-btm (bottom) → womens-bottoms',
        },
        slug,
        sourceTitle,
      );
    }
    if (/^f-t-/.test(slug) || /(?:^|-)box-cut-tee/.test(slug) || /(?:^|-)tee(?:-|$)/.test(slug)) {
      return {
        ...tok('tee'),
        product_type: 'Women > Tops > T-Shirt',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-tees',
      };
    }
    if (/^f-btdn/.test(slug)) {
      if (slug.includes('ogz') || slug.includes('-top')) {
        return {
          ...tok('btdn-top'),
          product_type: 'Women > Tops > Shirt',
          variant_profile: 'clothing_alpha',
          collection_handle: 'womens-tops',
          reason: 'Everlane f-btdn ogz → casual top',
        };
      }
      if (isEverlaneFlannelSlug(slug, sourceTitle)) {
        return withFlannelCopyFacts(
          {
            ...tok('flannel'),
            product_type: 'Women > Shirts > Casual',
            variant_profile: 'clothing_alpha',
            collection_handle: 'womens-shirts',
            reason: 'Everlane f-btdn flannel women\'s shirt → womens-shirt-qa90',
          },
          sourceTitle,
          slug,
        );
      }
      return {
        ...tok('btdn'),
        product_type: 'Women > Shirts > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-shirts',
      };
    }
    if (
      /(?:^|-)(denim-short|a-line-denim-short|tailored-short)/.test(slug) ||
      /\bshorts(?:-|$)/.test(slug) ||
      /(?:^|-)short(?:-|$)/.test(slug)
    ) {
      if (!slug.includes('short-sleeve') && !slug.includes('ss-') && !/\bshirt\b/.test(slug)) {
        return {
          ...tok('short'),
          product_type: 'Women > Shorts > Casual',
          variant_profile: 'clothing_alpha',
          collection_handle: 'womens-bottoms',
        };
      }
    }
    if (
      /(?:^|-)(jean|jeans|straight-jeans|wide-leg-pant|barrel-pant|utility-barrel|pnt)/.test(slug)
    ) {
      const jean = slug.includes('jean');
      return withBottomsCopyFacts(
        {
          ...tok(jean ? 'jean' : slug.includes('pnt') ? 'pnt' : 'pant'),
          product_type: jean ? 'Women > Jeans > Straight' : 'Women > Pants > Casual',
          variant_profile: jean ? 'clothing_numeric' : 'clothing_alpha',
          collection_handle: 'womens-bottoms',
          reason: slug.includes('barrel-pant')
            ? 'Everlane barrel pant slug'
            : 'Everlane womens pant slug',
        },
        slug,
        sourceTitle,
      );
    }
    if (slug.includes('fitted-shirt') || slug.includes('boatneck')) {
      return {
        ...tok('shirt'),
        product_type: 'Women > Shirts > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-shirts',
      };
    }
    if (slug.includes('cotton-crew') || /(?:^|-)crew(?:-|$)/.test(slug)) {
      if (!slug.includes('sweater') && !slug.includes('neck sweater') && !slug.includes('rollneck')) {
        return {
          ...tok('crew'),
          product_type: 'Women > Tops > T-Shirt',
          variant_profile: 'clothing_alpha',
          collection_handle: 'womens-tees',
          reason: 'Everlane crew tee slug (no “tee” token)',
        };
      }
    }
  }

  if (men) {
    if (/^m-swtr/.test(slug) || /(?:^|-)swtr(?:-|$)/.test(slug)) {
      const hoodieKnit = /\b(hoodie|fleece|fullzip|rollneck|crew)\b/.test(slug);
      return withSweaterCopyFacts(
        {
          ...tok('swtr'),
          product_type: hoodieKnit ? 'Men > Outerwear > Sweatshirt' : 'Men > Outerwear > Sweatshirt',
          variant_profile: 'clothing_alpha',
          collection_handle: 'mens-sweaters',
          reason: hoodieKnit
            ? 'Everlane knit/hoodie → mens-sweaters'
            : 'Everlane m-swtr → mens-sweaters',
        },
        slug,
        sourceTitle,
      );
    }
    if (/^m-otwr/.test(slug) || /(?:^|-)otwr(?:-|$)/.test(slug) || slug.includes('coach-jacket')) {
      return withOuterwearCopyFacts(
        {
          ...tok(slug.includes('puff') ? 'puff' : 'otwr'),
          product_type: everlaneOuterwearProductType('men', slug, sourceTitle),
          variant_profile: 'clothing_alpha',
          collection_handle: 'mens-outerwear',
          reason: slug.includes('puff')
            ? 'Everlane m-otwr puff → puffer jacket'
            : 'Everlane m-otwr → mens-outerwear',
        },
        slug,
        sourceTitle,
      );
    }
    if (/^m-btm/.test(slug) || /(?:^|-)btm(?:-|$)/.test(slug)) {
      const explicitJean = /\b(jean|jeans|denim)\b/.test(slug) && !slug.includes('jkt');
      const explicitPantName =
        /\beasy-pant\b/.test(slug) ||
        /mens-easy-pant/.test(slug) ||
        /(?:^|-)pnt(?:-|$)/.test(slug);
      if (explicitJean || explicitPantName) {
        return withBottomsCopyFacts(
          {
            ...tok(explicitJean ? 'jean' : 'pnt'),
            product_type: explicitJean ? 'Men > Jeans > Straight' : 'Men > Pants > Casual',
            variant_profile: explicitJean ? 'clothing_numeric' : 'clothing_alpha',
            collection_handle: 'mens-pants',
            reason: 'Everlane m-btm + pant token → mens-pants',
          },
          slug,
          sourceTitle,
        );
      }
      return withBottomsCopyFacts(
        {
          ...tok('btm'),
          product_type: 'Men > Pants > Casual',
          variant_profile: 'clothing_alpha',
          collection_handle: 'mens-bottoms',
          reason: 'Everlane m-btm (bottom) → mens-bottoms',
        },
        slug,
        sourceTitle,
      );
    }
    if (/\bjogger\b/.test(slug) || slug.includes('terry-jogger')) {
      return {
        ...tok('jogger'),
        product_type: 'Men > Pants > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-bottoms',
      };
    }
    if (/(?:^|-)chino(?:-|$)/.test(slug) || slug.includes('performance-chino')) {
      return withBottomsCopyFacts(
        {
          ...tok('chino'),
          product_type: 'Men > Pants > Casual',
          variant_profile: 'clothing_alpha',
          collection_handle: 'mens-pants',
          reason: 'Everlane chino slug → mens-pants',
        },
        slug,
        sourceTitle,
      );
    }
    if (/(?:^|-)chino(?:-|$)/.test(slug) || slug.includes('performance-chino')) {
      return withBottomsCopyFacts(
        {
          ...tok('chino'),
          product_type: 'Men > Pants > Casual',
          variant_profile: 'clothing_alpha',
          collection_handle: 'mens-pants',
          reason: 'Everlane chino slug → mens-pants',
        },
        slug,
        sourceTitle,
      );
    }
    if (
      /\b(waffle|thermal)\b/.test(slug) &&
      !/(?:^|-)tee(?:-|$)/.test(slug) &&
      !slug.includes('rugby-tee')
    ) {
      return {
        ...tok('waffle'),
        product_type: 'Men > Outerwear > Sweatshirt',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-sweaters',
        reason: 'Everlane thermal/waffle knit → mens-sweaters (not tee)',
      };
    }
    if (
      /\bpoplin\b/.test(slug) ||
      /\bcorduroy\b/.test((sourceTitle ?? '').toLowerCase()) ||
      /^m-btdn.*shrt/.test(slug) ||
      (slug.includes('fic-shrt') && /^m-btdn/.test(slug))
    ) {
      return {
        ...tok(slug.includes('fic-shrt') ? 'shrt' : 'shirt'),
        product_type: 'Men > Shirts > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-shirts',
        reason: 'Everlane woven shirt (corduroy / poplin / m-btdn shrt) → mens-shirt-qa90',
        copyFacts: (() => {
          const t = (sourceTitle ?? '').toLowerCase();
          const out =
            /\bpoplin\b/.test(slug) || t.includes('poplin')
              ? everlanePoplinShirtCopyFacts(sourceTitle)
              : [
                  'Product is a woven shirt (corduroy or poplin) — use mens-shirt QA; do not describe as linen or basic cotton tee.',
                  'No 6+ consecutive words from Source Title or Source Description (FAIL_COPY threshold).',
                ];
          if (/\bcorduroy\b/.test(t) || slug.includes('fic-shrt')) {
            out.push(
              'Pinwale corduroy: mention corduroy texture and long sleeves; forbid linen-only wording.',
            );
          }
          return out;
        })(),
      };
    }
    if (isEverlaneFlannelSlug(slug, sourceTitle)) {
      return withFlannelCopyFacts(
        {
          ...tok('flannel'),
          product_type: 'Men > Shirts > Casual',
          variant_profile: 'clothing_alpha',
          collection_handle: 'mens-shirts',
          reason: 'Everlane brushed flannel (m-btdn fla-*) → mens-shirt-qa90',
        },
        sourceTitle,
        slug,
      );
    }
    if (
      !(slug.includes('sweater') || slug.includes('swtr')) &&
      (/^m-t-/.test(slug) ||
        /(?:^|-)rugby-tee/.test(slug) ||
        /(?:^|-)tee(?:-|$)/.test(slug) ||
        slug.includes('cotton-crew') ||
        (/(?:^|-)crew(?:-|$)/.test(slug) && !slug.includes('rollneck') && !slug.includes('waffle')))
    ) {
      return {
        ...tok(slug.includes('cotton-crew') || slug.includes('crew') ? 'crew' : 'tee'),
        product_type: 'Men > Shirts > T-Shirt',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-tees',
        reason:
          slug.includes('tee') || slug.includes('cotton-crew')
            ? 'Everlane tee / crew slug'
            : 'Everlane crew-neck slug without “tee”',
      };
    }
    if (
      slug.includes('linen-ss') ||
      slug.includes('popover-shirt') ||
      (/\blinen\b/.test(slug) && /\bshirt\b/.test(slug))
    ) {
      return {
        ...tok('shirt'),
        product_type: 'Men > Shirts > Linen',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-shirts',
        reason: 'Everlane linen shirt slug',
        copyFacts: everlaneLinenShirtCopyFacts(sourceTitle),
      };
    }
    if (
      /\b(hoodie|fleece|fullzip|rollneck|waffle)\b/.test(slug) &&
      !slug.includes('jkt') &&
      !/^m-otwr/.test(slug)
    ) {
      return withHoodieCopyFacts(
        {
          ...tok('hoodie'),
          product_type: 'Men > Outerwear > Sweatshirt',
          variant_profile: 'clothing_alpha',
          collection_handle: 'mens-sweaters',
          reason: 'Everlane hoodie/fleece title slug → mens-sweaters',
        },
        slug,
        sourceTitle,
      );
    }
  }

  return null;
}