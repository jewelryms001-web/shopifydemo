/** Normalize lookup dataset rows (Postgres UI saves vs repo CSV header names). */

export function pickRowField(row: Record<string, string>, ...names: string[]): string {
  for (const name of names) {
    const v = String(row[name] ?? '').trim();
    if (v) return v;
  }
  const byLower = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    byLower.set(k.trim().toLowerCase(), String(v ?? '').trim());
  }
  for (const name of names) {
    const v = byLower.get(name.trim().toLowerCase());
    if (v) return v;
  }
  return '';
}

export function normalizeVendorRows(rows: Record<string, string>[]): Record<string, string>[] {
  return rows
    .map((r) => ({
      domain: pickRowField(r, 'domain', 'Domain', 'host', 'url'),
      vendor: pickRowField(r, 'vendor', 'Vendor', 'name', 'brand'),
      notes: pickRowField(r, 'notes', 'Notes'),
    }))
    .filter((r) => r.domain && r.vendor);
}

export function normalizePromptRows(rows: Record<string, string>[]): Record<string, string>[] {
  return rows
    .map((r) => ({
      prompt_id: pickRowField(r, 'prompt_id', 'Prompt ID', 'id'),
      name: pickRowField(r, 'name', 'Name'),
      'Prompt Title': pickRowField(r, 'Prompt Title', 'prompt_title', 'title'),
      'Prompt Description': pickRowField(
        r,
        'Prompt Description',
        'prompt_description',
        'description',
      ),
      'Prompt Tags': pickRowField(r, 'Prompt Tags', 'prompt_tags', 'tags'),
      'Prompt SEO title': pickRowField(r, 'Prompt SEO title', 'prompt_seo_title', 'seo_title'),
      'Prompt SEO description': pickRowField(
        r,
        'Prompt SEO description',
        'prompt_seo_description',
        'meta_description',
      ),
      'Prompt Image alt': pickRowField(r, 'Prompt Image alt', 'prompt_image_alt', 'image_alt'),
      'Prompt Category': pickRowField(r, 'Prompt Category', 'prompt_category', 'collection'),
      notes: pickRowField(r, 'notes', 'Notes'),
    }))
    .filter((r) => r.prompt_id);
}

export function normalizeVariantRows(rows: Record<string, string>[]): Record<string, string>[] {
  return rows
    .map((r) => ({
      preset_id: pickRowField(r, 'preset_id', 'Preset ID', 'preset id', 'Variant preset ID'),
      match_profile: pickRowField(r, 'match_profile', 'Match profile', 'Variant profile'),
      option1_name: pickRowField(r, 'option1_name', 'Option 1 name'),
      option1_values: pickRowField(r, 'option1_values', 'Option 1 values'),
      option2_name: pickRowField(r, 'option2_name', 'Option 2 name'),
      option2_values: pickRowField(r, 'option2_values', 'Option 2 values'),
      option3_name: pickRowField(r, 'option3_name', 'Option 3 name'),
      option3_values: pickRowField(r, 'option3_values', 'Option 3 values'),
      notes: pickRowField(r, 'notes', 'Notes'),
    }))
    .filter((r) => r.preset_id);
}

export function normalizeDisclosureRows(rows: Record<string, string>[]): Record<string, string>[] {
  return rows
    .map((r) => ({
      preset_id: pickRowField(r, 'preset_id', 'Preset ID', 'Disclosure preset ID'),
      match_profile: pickRowField(r, 'match_profile', 'Match profile', 'Variant profile'),
      keyword: pickRowField(r, 'keyword', 'Keyword'),
      priority: pickRowField(r, 'priority', 'Priority'),
      disclosure_text: pickRowField(
        r,
        'disclosure_text',
        'Disclosure text',
        'Disclosures',
        'disclosures',
      ),
    }))
    .filter((r) => r.preset_id);
}

export function vendorsUsable(rows: Record<string, string>[]): boolean {
  return rows.some((r) => pickRowField(r, 'domain') && pickRowField(r, 'vendor'));
}

export function promptsUsable(rows: Record<string, string>[]): boolean {
  return rows.some(
    (r) => pickRowField(r, 'prompt_id', 'Prompt ID') && pickRowField(r, 'Prompt Title'),
  );
}

export function variantsUsable(rows: Record<string, string>[]): boolean {
  return rows.some(
    (r) =>
      pickRowField(r, 'preset_id', 'Preset ID') &&
      pickRowField(r, 'option1_name', 'Option 1 name'),
  );
}

export function disclosuresUsable(rows: Record<string, string>[]): boolean {
  return rows.some(
    (r) =>
      pickRowField(r, 'preset_id', 'Preset ID') &&
      pickRowField(r, 'disclosure_text', 'Disclosure text'),
  );
}
