/** Vendor-specific QA copy guards (non-Everlane retailers). */

export function retailerCopyFacts(
  url: string,
  sourceTitle = '',
  _promptId = '',
): string[] | null {
  const u = url.toLowerCase();
  const hay = `${u} ${sourceTitle}`.toLowerCase();
  const facts: string[] = [];

  if (u.includes('svrn.com')) {
    if (
      hay.includes('plisse') ||
      hay.includes('pleated') ||
      hay.includes('blouson') ||
      hay.includes('homme pliss')
    ) {
      facts.push(
        'SVRN pleated outerwear: do NOT use Homme Plissé, Issey Miyake, or SVRN in listing copy.',
        'FORBIDDEN title spines that keep Slant + Blouson from the source — restructure (e.g. "Deep Navy Pleated Jacket with Angled Front Pockets").',
        'FORBIDDEN one-sentence spec echo: "crafted from medium weight pleated polyester featuring a classic collar, button front closure, slant patch pockets at the front and buttoned cuffs".',
        'Pattern rule: pleated/micro-pleat texture is NOT stripes — FORBIDDEN "stripe", "stripes", or "contrasting white stripes" unless Source Title/Description says stripe. Scrape beats image on pattern.',
        'Colour: Shadow Navy / deep navy only — do not invent contrast panels, piping, or white stripe accents.',
        'Split fabric, collar, buttons, pockets, and cuffs into separate sentences with different verbs — no "featuring" list matching source order.',
        'No 6+ consecutive words from Source Title or Source Description.',
      );
    }
  }

  return facts.length ? facts : null;
}