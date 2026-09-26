/** Shared URL audience detection (portal UI + lookup enrich). */

export type AudienceGender = 'men' | 'women' | 'kids';
export type AudienceChoice = 'auto' | AudienceGender;

export function detectGenderFromUrl(url: string): AudienceGender | null {
  const u = url.toLowerCase();
  if (/\/women\/|\/mujer\/|womens-/.test(u)) return 'women';
  if (/\/men\/|\/hombre\/|\/mens\/|-mens-|mens-/.test(u)) return 'men';
  if (/\/kids\/|\/boys\/|\/girls\/|\/children\//.test(u)) return 'kids';
  return null;
}

export function isGenderAmbiguous(url: string): boolean {
  return detectGenderFromUrl(url) === null;
}

export function parseAudienceGender(value: unknown): AudienceGender | null {
  const v = String(value || '').trim().toLowerCase();
  if (v === 'men' || v === 'women' || v === 'kids') return v;
  return null;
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
  if (choice !== 'auto') {
    return {
      lookupGender: choice,
      detectedFromUrl,
      ambiguous: false,
      canRun: true,
      audienceSource: 'manual',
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
      'This URL has no /men/, /women/, or /kids/ path. Choose Men, Women, or Kids before Run.',
  };
}
