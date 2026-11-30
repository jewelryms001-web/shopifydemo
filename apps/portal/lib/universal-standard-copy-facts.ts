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
      'Shoulder Knot dress: knot / asymmetric shoulder straps when factual — FORBIDDEN title reorder "Shoulder Knot Dress - {colour}" → "Elegant Knot Shoulder Dress in Black" (title Jaccard must stay under 45%).',
      'FORBIDDEN description opens copied from source: "Resort isn\'t just a fashion season", "Dress with ease while looking sleek", "latest addition to our Resort Collection", "premium stretch cotton jersey as our".',
      'Name premium stretch cotton jersey and care/machine wash when the scrape includes fabric or care — do not drop materials to generic "high-quality stretch cotton" only.',
      'No 6+ consecutive words from Source Title or Source Description.',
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
      'Monterey / brushed wool wrap cardigan: title must say wrap cardigan and brushed wool blend when factual.',
      'FORBIDDEN title clone: repeating the full source spine "Monterey Brushed Wool Blend Wrap Cardigan" with only "- Black" changed to "in Black" — entire title must be restructured (title Jaccard under 45%).',
      'FORBIDDEN body boilerplate from US footer scrape: "Plus Size. Straight Size", "Elevated essentials", "quality-focused and fit-obsessed", "free shipping and fast returns" — write product copy only.',
      'Paraphrase warmth, layering, and wool blend texture in new sentences — no "ultimate in style and comfort" filler.',
      'No 6+ consecutive words from Source Title or Description.',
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