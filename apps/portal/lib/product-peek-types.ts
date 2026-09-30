import type { AudienceGender, AudienceInferenceSource } from './audience-gender';

/**
 * Result of the portal "peek" — a light HTTP read of the competitor page done BEFORE n8n so the
 * portal can guess the audience and run lookups with the real title/description.
 * Isomorphic: imported by client components, so no server-only imports here.
 */
export type ProductPeekAudience = {
  gender: AudienceGender | null;
  confidence: number;
  source: AudienceInferenceSource;
  evidence: string[];
  /** `confidence >= AUDIENCE_CONFIDENT_THRESHOLD` — safe to run without a manual pick. */
  confident: boolean;
};

export type ProductPeekLookups = {
  vendor: string;
  productCategory: string;
  collection: string;
  promptId: string;
  variantPresetId: string;
  shopifyCategoryGid: string;
  shopifyCategoryName: string;
  disclosurePresetId: string;
};

export type ProductPeek = {
  ok: boolean;
  /** shopify_json | shopify_embedded | json_ld | open_graph | html_title | http_error | skipped */
  method: string;
  error?: string;
  url: string;
  title: string;
  description: string;
  productType: string;
  vendor: string;
  tags: string[];
  breadcrumbs: string[];
  imageUrl: string;
  price: string;
  audience: ProductPeekAudience;
  /** Lookup rules evaluated with the peeked text + resolved audience (null when audience unresolved). */
  lookups: ProductPeekLookups | null;
  fetchedAt: string;
  ms: number;
};

export function peekAudienceLabel(a: ProductPeekAudience | null | undefined): string {
  if (!a || !a.gender) return 'unclear';
  const g = a.gender.charAt(0).toUpperCase() + a.gender.slice(1);
  return `${g} ${a.confidence}%`;
}
