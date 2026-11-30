// QA-first pilot — Analyze image drops stub flags; decide listing vs mannequin.
// Run once for all items — vision may emit multiple items; downstream listing must be single.
const vision = $input.first()?.json ?? {};
const row = $('Active product row').first().json;

let stubCopy = false;
try {
  stubCopy = Boolean($('QA-first scrape image stub').first().json.qa_first_copy_phase);
} catch {
  /* post-QA image pass — stub did not run this branch */
}

const qa = String(row['QA Status'] || '').trim().toUpperCase();
const score = Number(row['AI Score'] || 0);
const shopifyUrl = String(row['Shopify Product URL'] || '').trim();
const listingAlreadyPassed =
  (qa === 'PASS' || qa === 'PASS_NO_IMAGE') && score >= 90 && !shopifyUrl;

const routeToListing =
  stubCopy && !listingAlreadyPassed && qa !== 'PASS' && qa !== 'PASS_NO_IMAGE' && !shopifyUrl;

return [
  {
    json: {
      ...vision,
      qa_first_route_listing: routeToListing,
    },
  },
];