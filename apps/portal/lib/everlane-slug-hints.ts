/** Everlane short product slug segments (f-swtr, m-btm, womens-*-midi-skirt). */

import type { AudienceGender } from './audience-gender';

export type EverlaneSlugHint = {
  product_type: string;
  variant_profile: string;
  collection_handle: string;
  /** Tokens we matched in the URL (for preview highlighting). */
  slugTokens: string[];
  reason: string;
};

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
    if (/^f-swtr/.test(slug) || /(?:^|-)swtr(?:-|$)/.test(slug)) {
      return {
        ...tok('swtr'),
        product_type: 'Women > Tops > Sweater',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-sweaters',
      };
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
      return {
        ...tok('otwr'),
        product_type: 'Women > Outerwear > Jacket',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-outerwear',
      };
    }
    if (/^f-btm/.test(slug) || /(?:^|-)btm(?:-|$)/.test(slug)) {
      return {
        ...tok('btm'),
        product_type: 'Women > Pants > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-bottoms',
      };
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
      return {
        ...tok('btdn'),
        product_type: 'Women > Shirts > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-shirts',
      };
    }
    if (/(?:^|-)(denim-short|a-line-denim-short|tailored-short)/.test(slug) || /\bshort(?:-|$)/.test(slug)) {
      if (!slug.includes('short-sleeve') && !slug.includes('ss-')) {
        return {
          ...tok('short'),
          product_type: 'Women > Shorts > Casual',
          variant_profile: 'clothing_alpha',
          collection_handle: 'womens-bottoms',
        };
      }
    }
    if (/(?:^|-)(jean|jeans|straight-jeans|wide-leg-pant|barrel-pant|utility-barrel)/.test(slug)) {
      return {
        ...tok(slug.includes('jean') ? 'jean' : 'pant'),
        product_type: slug.includes('jean')
          ? 'Women > Jeans > Straight'
          : 'Women > Pants > Casual',
        variant_profile: slug.includes('jean') ? 'clothing_numeric' : 'clothing_alpha',
        collection_handle: 'womens-bottoms',
      };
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
      return {
        ...tok('swtr'),
        product_type: hoodieKnit ? 'Men > Outerwear > Sweatshirt' : 'Men > Outerwear > Sweatshirt',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-sweaters',
        reason: hoodieKnit
          ? 'Everlane knit/hoodie → mens-sweaters'
          : 'Everlane m-swtr → mens-sweaters',
      };
    }
    if (/^m-otwr/.test(slug) || /(?:^|-)otwr(?:-|$)/.test(slug) || slug.includes('coach-jacket')) {
      return {
        ...tok('otwr'),
        product_type: 'Men > Outerwear > Jacket',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-outerwear',
      };
    }
    if (/^m-btm/.test(slug) || /(?:^|-)btm(?:-|$)/.test(slug)) {
      const explicitJean = /\b(jean|jeans|denim)\b/.test(slug) && !slug.includes('jkt');
      const explicitPantName = /\beasy-pant\b/.test(slug) || /mens-easy-pant/.test(slug);
      if (explicitJean || explicitPantName) {
        return {
          ...tok(explicitJean ? 'jean' : 'pant'),
          product_type: explicitJean ? 'Men > Jeans > Straight' : 'Men > Pants > Casual',
          variant_profile: explicitJean ? 'clothing_numeric' : 'clothing_alpha',
          collection_handle: 'mens-pants',
        };
      }
      return {
        ...tok('btm'),
        product_type: 'Men > Pants > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-bottoms',
        reason: 'Everlane m-btm (no explicit jean/pant name) → mens-bottoms',
      };
    }
    if (/\bjogger\b/.test(slug) || slug.includes('terry-jogger')) {
      return {
        ...tok('jogger'),
        product_type: 'Men > Pants > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-bottoms',
      };
    }
    if (
      !(slug.includes('sweater') || slug.includes('swtr')) &&
      (/^m-t-/.test(slug) ||
        /(?:^|-)rugby-tee/.test(slug) ||
        /(?:^|-)tee(?:-|$)/.test(slug) ||
        slug.includes('cotton-crew') ||
        (/(?:^|-)crew(?:-|$)/.test(slug) && !slug.includes('rollneck')))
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
    if (slug.includes('linen-ss') || slug.includes('popover-shirt') || /^m-btdn/.test(slug)) {
      return {
        ...tok('shirt'),
        product_type: 'Men > Shirts > Linen',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-shirts',
      };
    }
    if (
      /\b(hoodie|fleece|fullzip|rollneck|waffle)\b/.test(slug) &&
      !slug.includes('jkt') &&
      !/^m-otwr/.test(slug)
    ) {
      return {
        ...tok('hoodie'),
        product_type: 'Men > Outerwear > Sweatshirt',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-sweaters',
        reason: 'Everlane hoodie/fleece title slug → mens-sweaters',
      };
    }
  }

  return null;
}