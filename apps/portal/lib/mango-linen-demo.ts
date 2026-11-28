import type { ProductRecord } from './product-types';
import { EMPTY_PRODUCT } from './product-types';

const MANGO_LINEN_PATH = '37031400';

/** Full pipeline output for CEO demo — Mango linen shirt (matches sheet row). */
export function isMangoLinenDemoUrl(url: string) {
  const u = url.toLowerCase();
  return u.includes('mango.com') && (u.includes(MANGO_LINEN_PATH) || u.includes('100-linen-shirt'));
}

export function buildMangoLinenDemo(productUrl: string): ProductRecord {
  return {
    ...EMPTY_PRODUCT,
    productUrl,
    forceBrowser: false,
    vendor: 'Mango',
    productCategory: 'Men > Shirts > Linen',
    variantProfile: 'clothing_alpha',
    variantPresetId: 'uk-shirts',
    option1Name: 'Size',
    option1Values: 'XS,S,M,L,XL,XXL',
    option2Name: 'Color',
    option2Values: 'Black,Navy,White',
    option3Name: '',
    option3Values: '',
    collection: 'mens-shirts',
    title: 'Lightweight Linen Shirt for Men in Light Blue',
    description:
      '<p>This men\'s linen shirt combines style and comfort, perfect for warm weather. It features a relaxed silhouette with a stand collar and long sleeves, making it a versatile addition to any wardrobe.</p><p>Crafted from breathable woven linen, this shirt ensures you stay cool in the summer heat. Whether you\'re heading to a casual outing or enjoying a laid-back day at home, this lightweight piece is an ideal choice for effortless styling.</p>',
    productImageUrl: 'https://media.mango.com/is/image/punto/37031400-51-002?wid=1024',
    competitorPrice: '99.99',
    competitorCurrency: 'USD',
    sizes: 'XS,S,M,L,XL,XXL',
    colors: 'Black,Navy,White',
    lengths: '',
    scrapedVariants: '[]',
    price: '99.99',
    sku: 'MELI-258B3Z',
    inventoryQuantity: '1',
    promptId: 'mango-linen-qa90',
    status: 'LIVE_DRAFT',
    tags: "men's shirt, linen weave, summer layering, smart casual, breathable, lightweight, warm weather, wardrobe staple",
    seoTitle: 'Stylish Lightweight Summer Linen Shirt for Men',
    seoDescription:
      'Discover the comfort of this linen shirt for men, ideal for summer. Versatile styling and breathable fabric make it a must-have.',
    imageAlt: "Light blue men's linen shirt with long sleeves and stand collar",
    shopifyCategory: 'Men > Shirts > Linen',
    disclosurePresetId: 'uk-shirts',
    disclosures:
      'Care: Machine wash at 30°C with similar colours. Do not bleach. Iron on low heat. Fit notes: Refer to size guide for chest and length. Colour may vary slightly between batches.',
    scrapeStatus: 'SCRAPED',
    scrapeMethod: 'json_ld',
    sourceProductUrl:
      productUrl ||
      'https://shop.mango.com/us/en/p/men/shirts/linen/regular-fit-100-linen-shirt/37031400/51/00',
    sourceTitle: 'Regular-fit 100% linen shirt - Men | MANGO USA',
    sourceDescription:
      '100% linen fabric. Regular fit. Band collar. Long sleeves with buttoned cuffs. Front button closure',
    qaStatus: 'PASS',
    aiScore: 90,
    overlapPercent: 23,
    qaIssues: 'Category set: gid://shopify/TaxonomyCategory/aa-1-13-7',
    urlHandle: 'lightweight-linen-shirt-for-men-in-light-blue',
    generatedImageUrl: 'https://i.ibb.co/svK8Gmw7/edit.png',
    shopifyImageUrl:
      'https://cdn.shopify.com/s/files/1/0793/5734/5970/files/product_641bb51d-8970-41e2-9192-422b8cdd0c45.png?v=1790104252',
    shopifyProductUrl:
      'https://0kaz4e-ru.myshopify.com/products/lightweight-linen-shirt-for-men-in-light-blue',
    taxonomyCategoryGid: 'gid://shopify/TaxonomyCategory/aa-1-13-7',
    taxonomyCategoryName: 'Shirts',
    taxonomyCategoryPath: 'Apparel & Accessories > Clothing > Clothing Tops > Shirts',
  };
}
