#!/usr/bin/env python3
"""Force re-scrape on failed/blocked rows + clearer Lululemon/Browserless blocked messages."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

NEEDS_SCRAPE_FN = r"""function needsScrape(row, productUrl) {
  if (!productUrl) return false;
  const status = String(row['Scrape Status'] || '').trim().toUpperCase();
  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  const method = String(row['Scrape method'] || '').trim().toLowerCase();
  const lastUrl = String(row['Source Product URL'] || '').trim();

  // Always re-scrape failed / blocked / partial rows
  const retryStatuses = [
    'NEEDS_BROWSER', 'SCRAPED_NO_IMAGE', 'SCRAPED_PARTIAL', 'BLOCKED', 'BLOCKED_NO_IMAGE',
  ];
  if (retryStatuses.some((s) => status.includes(s) || qa.includes(s))) return true;
  if (method === 'blocked' || method === 'http') {
    const host = productUrl.replace(/^https?:\\/\\//, '').split('/')[0].replace(/^www\\./, '').toLowerCase();
    const browserSites = [
      'macys.com', 'mango.com', 'express.com', 'nordstrom.com', 'zara.com',
      'hm.com', 'asos.com', 'uniqlo.com', 'gap.com', 'oldnavy.com',
      'lululemon.com', 'calvinklein.us', 'calvinklein.com', 'tommy.com',
      'abercrombie.com', 'ralphlauren.com',
    ];
    if (browserSites.some((d) => host === d || host.endsWith('.' + d))) return true;
  }

  if (status !== 'SCRAPED') return true;
  if (lastUrl && lastUrl !== productUrl) return true;

  const imageUrl = String(row['Product image URL'] || row.validated_image_url || '').trim();
  const title = String(row['Title'] || '').trim();
  if (!isDirectImageUrl(imageUrl) || !title) return true;
  return false;
}"""

PREPARE_BLOCKED_JS = r"""const row = $('Active product row').first().json;
const productUrl = String(row['Product URL'] || row.source_product_url || '').trim();
const scrapeMethod = String(row['Scrape method'] || row.scrape_method || row.fetch_method || '').toLowerCase();
const needsBrowser = row.needs_browser_site || String(row['Scrape Status'] || '').includes('NEEDS_BROWSER');

let scrapeStatus = 'SCRAPED_NO_IMAGE';
let issue = 'No product image found. Paste a direct image URL in Product image URL column, or re-scrape.';

if (needsBrowser) {
  scrapeStatus = 'NEEDS_BROWSER';
  if (scrapeMethod === 'browser') {
    issue = 'Browserless ran but no product image was extracted. Check Browserless API credential (token param), try production-lon.browserless.io, or paste Product image URL manually.';
  } else if (scrapeMethod === 'http') {
    issue = 'Lululemon/bot site was scraped via HTTP (blocked). Re-import latest workflow, set Force browser=YES, and add Browserless API credential.';
  } else {
    issue = 'Bot-protected site (Lululemon/Mango/Zara). Add Browserless API credential on Browserless fetch page node, or set Force browser=YES on the sheet row.';
  }
}

return [{
  json: {
    'Product URL': productUrl,
    SKU: row.SKU || row.validated_sku || '',
    'Scrape Status': scrapeStatus,
    Status: needsBrowser ? 'NEEDS_BROWSER' : 'NEEDS_IMAGE',
    'QA Status': 'BLOCKED_NO_IMAGE',
    'QA Issues': issue,
    'Scrape method': scrapeMethod || 'blocked',
    'Product image URL': '',
    'Title': '',
    'Description': '',
  },
}];"""


def main():
    data = json.loads(WORKFLOW.read_text())

    for node in data["nodes"]:
        name = node.get("name", "")
        if name == "Validate sheet row":
            code = node["parameters"]["jsCode"]
            code = re.sub(
                r"function needsScrape\(row, productUrl\) \{[\s\S]*?\n\}",
                NEEDS_SCRAPE_FN,
                code,
                count=1,
            )
            node["parameters"]["jsCode"] = code
        elif name == "Prepare scrape blocked":
            node["parameters"]["jsCode"] = PREPARE_BLOCKED_JS

    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")
    print("Patched re-scrape + blocked messages into", WORKFLOW)


if __name__ == "__main__":
    main()
