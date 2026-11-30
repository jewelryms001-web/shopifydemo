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