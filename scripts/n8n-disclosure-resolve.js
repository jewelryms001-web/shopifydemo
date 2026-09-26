/**
 * DisclosureLibrary resolver — keep in sync with apps/portal/lib/lookup-enrich.ts
 * and sheet-disclosure-library.csv (run scripts/sync-disclosure-library-to-org.py).
 */

function resolveDisclosureFromLibrary(rows, searchText, variantProfile) {
  const search = String(searchText || '').toLowerCase();
  const profile = String(variantProfile || '').trim();
  let bestRow = null;
  let bestPriority = -1;

  for (const row of rows || []) {
    const kw = String(row.keyword || '').trim().toLowerCase();
    if (!kw || !search.includes(kw)) continue;
    const pri = parseInt(String(row.priority || '0'), 10);
    if (pri > bestPriority) {
      bestPriority = pri;
      bestRow = row;
    }
  }

  if (bestRow) {
    return {
      presetId: String(bestRow.preset_id || '').trim(),
      disclosures: String(bestRow.disclosure_text || '').trim(),
    };
  }

  const byProfile = (rows || []).find(
    (r) => String(r.match_profile || '').trim() === profile,
  );
  if (byProfile) {
    return {
      presetId: String(byProfile.preset_id || '').trim(),
      disclosures: String(byProfile.disclosure_text || '').trim(),
    };
  }

  const fallback =
    (rows || []).find((r) => String(r.preset_id || '').trim() === 'uk-general') ||
    (rows || [])[(rows || []).length - 1];
  return {
    presetId: String(fallback?.preset_id || 'uk-general').trim(),
    disclosures: String(fallback?.disclosure_text || '').trim(),
  };
}

if (typeof module !== 'undefined') {
  module.exports = { resolveDisclosureFromLibrary };
}
