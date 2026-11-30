/** Vendor QA hints appended to prompt description (Universal Standard). */

export function universalStandardCopyFacts(
  url: string,
  sourceTitle = '',
  promptId = '',
): string[] | null {
  const u = url.toLowerCase();
  if (!u.includes('universalstandard.com')) return null;

  const hay = `${url} ${sourceTitle}`.toLowerCase();
  const slug = (() => {
    const i = u.indexOf('/products/');
    if (i < 0) return u;
    return u.slice(i + '/products/'.length).split('?')[0];
  })();

  const facts: string[] = [];

  if (slug.includes('cloud-rib') || hay.includes('cloud rib')) {
    facts.push(
      'Cloud Rib long-sleeve V-neck tee: mention fine rib / ribbed jersey (sustainable rib jersey when factual) — not generic cotton jersey only.',
      'FORBIDDEN title pattern from source: "Long Sleeve V-Neck Tee" plus hyphen colour stripe chain (e.g. "Nordic Blue Stripe") — reorder words and avoid 4+ word runs from source title.',
      'FORBIDDEN titles like "Women\'s Long Sleeve V-Neck Tee in Nordic Blue Stripe" when that mirrors the scrape title spine.',
      'Paraphrase slim fit, deep V-neck, and layering in new sentences — no "crazy comfortable", "fits like it was made just for you", or other source marketing phrases.',
      'No 6+ consecutive words from Source Title or Source Description; title Jaccard must stay under 45%.',
    );
  }

  if (slug.includes('ponte') && (slug.includes('skirt') || /\bponte skirt\b/.test(hay))) {
    facts.push(
      'Universal Standard ponte skirt (Carla etc.): keep skirt in title when source is a skirt — do not rename to dress unless the source title says dress.',
      'FORBIDDEN title mirrors: "Carla Ponte Skirt - {colour}", "Black Midi Ponte Skirt for Women" — reorder words; colour only once; title Jaccard under 45%.',
      'No 6+ consecutive words from body: "premium mid-weight ponte", "office or dressed up", "stretchy, smoothing", "soft flare at the hem" in source order.',
    );
  }

  if (slug.includes('shoulder-knot') || /\bshoulder knot dress\b/.test(hay)) {
    facts.push(
      'Shoulder Knot dress: mention knot straps / asymmetric shoulders and stretch cotton jersey when factual — drop US style name "Shoulder Knot" from title spine.',
      'HARD FAIL title clones (do not write these): "Elegant Knot Shoulder Dress in Black", "Knot Shoulder Dress", "Shoulder Knot Dress in Black", any title keeping Knot + Shoulder + Dress in source word order.',
      'Title MUST restructure: e.g. "Black Jersey Asymmetric-Knot Midi" or "Knot-Strap Black Dress" — not adjective insert ("Elegant") before the same noun chain.',
      'FORBIDDEN title consecutive pairs from source: "Shoulder Knot", "Knot Dress"; title Jaccard must stay under 45%.',
      'FORBIDDEN description opens: "Resort isn\'t just a fashion season", "Dress with ease while looking sleek", "latest addition to our Resort Collection".',
      'FORBIDDEN body echo chains: "asymmetric shoulder straps", "chic knot detail", "premium stretch cotton jersey" in the same order as source — paraphrase fabric and strap construction with new sentences.',
      'No 6+ consecutive words from Source Title or Source Description.',
    );
  }

  if (
    slug.includes('dakota-denim') ||
    (slug.includes('denim-dress') && /\bdakota\b/.test(hay))
  ) {
    facts.push(
      'Dakota denim shirt-dress: drop style name Dakota from title — use denim shirt dress / stretch-denim shirtdress with colour once (not "Dakota Denim Dress - {colour}").',
      'FORBIDDEN title clones: "Stretch-Denim Shirt Dress in {Colour}" or repeating Shirt + Dress + denim + colour in source noun order — restructure (e.g. "Indigo Comfort Denim Shirtdress with Jean-Jacket Bodice").',
      'Title must stay under 45% Jaccard vs source: change head noun order (do not lead with Stretch-Denim Shirt Dress).',
      'Mention hybrid construction when factual: jean-jacket-style bodice with skirt (not vague "stylish shirt dress" only).',
      'Mention high-stretch comfort denim / cotton-blend denim with movement when factual — paraphrase fabric; no marketing monologue from source.',
      'FORBIDDEN description openers: "You liked that band", "The struggle is real", "beloved denim skirt", "clean-finished and super cute" in source order.',
      'QA ≥90: include shirt collar/placket or bodice detail, skirt silhouette/length, dark indigo wash, casual occasion, and stretch denim hand-feel — from image + scrape facts.',
      'No 6+ consecutive words from Source Title or Description; title Jaccard under 45%.',
    );
  }

  if (!facts.length && promptId === 'womens-dress-qa90' && slug.includes('-dress')) {
    facts.push(
      'Universal Standard dress slug: title must not mirror "{Style Name} Dress - {Colour}" with adjective reorder only — new headline structure.',
      'No 6+ consecutive words from Source Title or Description; title Jaccard under 45%.',
    );
  }

  if (
    slug.includes('cooling-cupro') ||
    slug.includes('perfect-palais') ||
    (/\bcupro\b/.test(hay) && /\bwide[- ]leg\b/.test(hay) && /\bpant/.test(hay))
  ) {
    facts.push(
      'Perfect Palais cooling cupro wide leg pant: title must name cupro or cooling cupro and wide leg — UK listing may say trousers; not generic comfort-only titles.',
      'FORBIDDEN title mirrors: "Cooling Cupro Wide Leg Trousers in Black" or any title repeating "Cooling Cupro Wide Leg" + trousers/pant + colour (title Jaccard under 45%).',
      'New title structure — do not lead with the full "Perfect Palais" product name spine from source.',
      'Body must state cooling cupro and wide leg silhouette; FORBIDDEN vague-only copy ("premium fabric", "ultimate comfort", "breezy feel") with no cupro.',
      'FORBIDDEN description chains: "cool breeze on your tropical vacation", "Flowy, airy, and elegant", "smooth as silk", "cooling cupro is as smooth" — paraphrase drape and breathability.',
      'Styling "wear with button-downs, tanks, tees" is pairing advice — not the product type; do not drop cupro to describe tees.',
      'No 6+ consecutive words from Source Title or Source Description.',
    );
  }

  if (!facts.length && promptId === 'womens-trouser-qa90' && /\b(pant|trouser)\b/.test(slug)) {
    facts.push(
      'Universal Standard bottom: avoid "{Fabric} Wide Leg … in {Colour}" title clones — new headline; title Jaccard under 45%.',
      'No 6+ consecutive words from Source Title or Description.',
    );
  }

  if (
    slug.includes('wrap-cardigan') ||
    slug.includes('monterey') ||
    (/\bwrap\b/.test(hay) && /\bcardigan\b/.test(hay) && /\bbrushed wool\b/.test(hay))
  ) {
    facts.push(
      'Monterey brushed wool wrap cardigan: title must mention wrap cardigan + brushed wool (blend optional) — drop style name Monterey entirely.',
      'FORBIDDEN title clones (FAIL_COPY): "Brushed Wool Blend Wrap Cardigan", "Brushed Wool Blend Wrap Cardigan in Black", or any title with 4+ consecutive words from the source title spine after removing Monterey and colour.',
      'FORBIDDEN consecutive title pairs from source order: "Brushed Wool", "Wool Blend", "Blend Wrap", "Wrap Cardigan" — reorder (e.g. "Black Wool Wrap Knit" or "Brushed Wool Wrap Layer in Black") with Cardigan not adjacent to Blend.',
      'Do not suffix colour as "Classic Black" when scrape is plain Black — use "in Black" or lead with Black once.',
      'FORBIDDEN body boilerplate from US footer scrape: "Plus Size. Straight Size", "Elevated essentials", "quality-focused and fit-obsessed", "free shipping and fast returns" — write product copy only.',
      'Paraphrase warmth, tie-front wrap, and brushed wool in new sentences — no "luxurious brushed wool blend" if that mirrors the scrape title phrase.',
      'No 6+ consecutive words from Source Title or Description; title Jaccard must stay under 45%.',
    );
  }

  if (
    facts.length === 0 &&
    /\bcardigan\b/.test(hay) &&
    (promptId === 'womens-sweater-qa90' || promptId === 'womens-tee-qa90')
  ) {
    facts.push(
      'Button-front cardigan in source: title must say cardigan — not "Slim Cashmere Crew" or crew pullover when source is cardigan.',
      'No 6+ consecutive words from Source Title or Source Description (FAIL_COPY).',
    );
  }

  if (!facts.length) return null;

  facts.push('No pipe-colour or "Product Name - Colour" title clones from Universal Standard PDPs.');
  return facts;
}