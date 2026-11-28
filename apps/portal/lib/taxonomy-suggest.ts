import fs from 'node:fs';
import path from 'node:path';
import type { AudienceGender } from './audience-gender';

export type TaxonomyLeaf = {
  id: string;
  name: string;
  full_name: string;
};

export type TaxonomySuggestion = {
  id: string;
  name: string;
  fullName: string;
  gid: string;
  score: number;
};

let leavesCache: TaxonomyLeaf[] | null = null;

function dataDir() {
  const candidates = [
    process.env.PORTAL_LOOKUP_DIR,
    path.join(process.cwd(), 'data'),
    path.join(process.cwd(), 'lookup'),
    path.join(process.cwd(), '..', '..', 'lookup'),
    path.join(process.cwd(), '..', '..'),
  ].filter(Boolean) as string[];
  for (const base of candidates) {
    const p = path.join(base, 'taxonomy-apparel-leaves.json');
    const alt = path.join(base, 'data', 'taxonomy-apparel-leaves.json');
    if (fs.existsSync(p)) return p;
    if (fs.existsSync(alt)) return alt;
  }
  return path.join(process.cwd(), 'data', 'taxonomy-apparel-leaves.json');
}

export function loadTaxonomyLeaves(): TaxonomyLeaf[] {
  if (leavesCache) return leavesCache;
  const filePath = dataDir();
  if (!fs.existsSync(filePath)) {
    leavesCache = [];
    return leavesCache;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as { leaves?: TaxonomyLeaf[] };
    leavesCache = raw.leaves || [];
  } catch {
    leavesCache = [];
  }
  return leavesCache;
}

export function taxonomyLeafById(shortId: string): TaxonomyLeaf | null {
  const id = String(shortId || '').trim();
  if (!id) return null;
  return loadTaxonomyLeaves().find((l) => l.id === id) || null;
}

export function gidFromShortId(shortId: string): string {
  const id = String(shortId || '').trim();
  if (!id) return '';
  if (id.startsWith('gid://')) return id;
  return `gid://shopify/TaxonomyCategory/${id}`;
}

function tokenize(hay: string): string[] {
  return hay
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);
}

function isKidsPath(fullName: string): boolean {
  const f = fullName.toLowerCase();
  return (
    f.includes("baby & children's") ||
    f.includes('children') ||
    f.includes(' toddler') ||
    f.includes('> baby ')
  );
}

/** Shopify parent categories used in keyword map but omitted from apparel leaves export. */
const PARENT_TAXONOMY: Record<string, { name: string; fullName: string }> = {
  'aa-1-13-7': {
    name: 'Shirts',
    fullName: 'Apparel & Accessories > Clothing > Clothing Tops > Shirts',
  },
  'aa-1-13-8': {
    name: 'T-Shirts',
    fullName: 'Apparel & Accessories > Clothing > Clothing Tops > T-Shirts',
  },
  'aa-1-12': {
    name: 'Pants',
    fullName: 'Apparel & Accessories > Clothing > Pants',
  },
};

/** Reject women's lingerie / men's-only paths when audience is known. */
export function taxonomyGidAllowedForAudience(
  gid: string,
  audience: AudienceGender | null,
): boolean {
  if (!gid || !audience) return true;
  const described = describeTaxonomyGid(gid);
  const full = (described?.fullName || '').toLowerCase();
  if (!full) return true;
  if (audience === 'men') {
    if (
      full.includes('lingerie') ||
      full.includes("women's") ||
      full.includes('maternity') ||
      full.includes('> bras')
    ) {
      return false;
    }
  }
  if (audience === 'women') {
    if (full.includes("men's") && !full.includes("women's") && !full.includes('unisex')) {
      return false;
    }
  }
  return true;
}

function scoreLeaf(
  leaf: TaxonomyLeaf,
  hay: string,
  tokens: string[],
  audience: AudienceGender | null,
): number {
  const name = leaf.name.toLowerCase();
  const full = leaf.full_name.toLowerCase();
  let score = 0;

  if (audience === 'kids') {
    if (isKidsPath(leaf.full_name)) score += 8;
  } else if (audience === 'men' || audience === 'women') {
    if (isKidsPath(leaf.full_name)) score -= 40;
    if (audience === 'men') {
      if (full.includes('maternity')) score -= 80;
      if (full.includes('lingerie') || full.includes("women's")) score -= 100;
      if (full.includes('clothing tops') || full.includes("men's")) score += 12;
    }
    if (audience === 'women' && full.includes("men's") && !full.includes("women's")) score -= 80;
    if (full.includes('outerwear') || full.includes('pants') || full.includes('shirts'))
      score += 2;
  }

  if (hay.includes(name)) score += 12;
  for (const t of tokens) {
    if (t === 'shirt' || t === 'shirts') {
      if (name === 'shirts' || name === "men's shirts") score += 8;
      else if (name.includes('undershirt')) score -= 20;
      else if (name.includes('shirt')) score += 2;
    } else if (name.includes(t) || t.includes(name)) score += 6;
    if (full.includes(t)) score += 2;
  }

  if (/\btrucker\b/.test(hay) && name.includes('trucker')) score += 25;
  if (/\bfield[- ]?jackets?\b/.test(hay) && name === 'Trench Coats') score += 28;
  if (/\bfield[- ]?jackets?\b/.test(hay) && name === 'Sport Jackets') score -= 20;
  if (/\b(jean|jeans|denim)\b/.test(hay) && name === 'jeans') score += 18;
  if (/\b(pant|pants|baggy|straight|chino|trouser)\b/.test(hay)) {
    if (name === 'trousers' || name === 'jeans' || name === 'chinos' || name === 'joggers')
      score += 10;
  }
  if (/\b(shirt|oxford|linen)\b/.test(hay) && name === 'shirts') score += 14;
  if (/\b(hoodie|hoodies)\b/.test(hay) && name === 'hoodies') score += 14;
  if (/\b(dress|dresses|maxi|midi)\b/.test(hay) && name === 'dresses') score += 14;
  if (/\b(sneaker|trainer|shoe|boot)\b/.test(hay) && full.includes('> shoes >')) score += 12;

  return score;
}

export function suggestTaxonomyFromIndex(
  haystack: string,
  audienceGender: AudienceGender | null = null,
): TaxonomySuggestion | null {
  const leaves = loadTaxonomyLeaves();
  if (!leaves.length) return null;
  const hay = haystack.toLowerCase();
  const tokens = tokenize(haystack);

  let best: TaxonomySuggestion | null = null;
  for (const leaf of leaves) {
    const score = scoreLeaf(leaf, hay, tokens, audienceGender);
    if (score <= 0) continue;
    if (!best || score > best.score) {
      best = {
        id: leaf.id,
        name: leaf.name,
        fullName: leaf.full_name,
        gid: gidFromShortId(leaf.id),
        score,
      };
    }
  }
  return best && best.score >= 8 ? best : null;
}

export function describeTaxonomyGid(gid: string): { name: string; fullName: string; id: string } | null {
  const m = /TaxonomyCategory\/(.+)$/.exec(gid);
  if (!m) return null;
  const leaf = taxonomyLeafById(m[1]);
  if (leaf) return { id: leaf.id, name: leaf.name, fullName: leaf.full_name };
  const parent = PARENT_TAXONOMY[m[1]];
  if (parent) return { id: m[1], name: parent.name, fullName: parent.fullName };
  return { id: m[1], name: m[1], fullName: '' };
}
