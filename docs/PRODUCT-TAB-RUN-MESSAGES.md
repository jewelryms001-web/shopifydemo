# Product tab — run timer & messages (for demos)

## Leaving the page while running

| Action | Behaviour |
|--------|-----------|
| **Close tab / refresh** | Browser “Leave site?” prompt while `running` |
| **Switch to another browser tab** | No prompt — `RunWatchBanner` keeps polling; toast when finished |
| **Open Quality / Batch in portal** | Background watch continues; strip links back to Product |
| **New browser tab** | `localStorage` watch + resume on Product for ~15 min |

---

## Sticky bar (while `running`)

| UI part | Meaning |
|---------|---------|
| **Timer** (`0:00` → `M:SS`) | Elapsed since Run started (`runStartedAt`) |
| **Stage line** (main text) | `statusHint` when the API sends an override; otherwise **one line per sheet phase** (no carousel) |
| **Progress bar** | Weighted steps: Queue → Scrape → Vision → AI copy → QA → Shopify |
| **Subline** (second line) | Static detail for the same phase; falls back to `slowRunNudge` on long runs |

### Stage phases (from sheet cells)

Copy/QA messaging waits until **image pipeline complete** (front + side + material URLs, or `Image views status` READY) — even if Title appears early.

While **front URL is not on the sheet yet**, the sticky bar advances every **12s** through front → side → material crop → CDN (demo pacing). Shopify preview **Front / Side / Material** tabs follow the same step. Once sheet URLs land, messaging follows the sheet.

**n8n production:** `PortalShopiProAddV5.10.7.json` — **Cloudinary** only (`Merge Cloudinary view metadata` applies center crop on material). Not ImgBB. Re-sync with `python3 scripts/sync-merge-cloudinary-portal-workflow.py` after editing `scripts/n8n-merge-cloudinary-view-meta.js`.

| Phase | When |
|-------|------|
| sync | No row data yet |
| kms | Vendor on row |
| scrape | Scrape Status set |
| vision_gen_front | Reference image, generating front |
| vision_gen_side | Front URL, cropping / generating side |
| cdn_host | Front + side on row, hosting CDN URLs |
| copy | Images done **and** listing Title on row |
| qa_shopify | QA PASS |
| qa_fail | QA FAIL |
| shopify | Shopify product URL |

### Poll / API overrides (replaces stage line when applicable)

| Message | When |
|---------|------|
| Reading the competitor page to decide Men / Women / Kids… | Before start if audience ambiguous |
| Engine started at {time} — syncing with the sheet | Right after webhook |
| Engine started — syncing with the sheet. | First poll tick |
| Quality check failed — finishing run… | QA failed |
| QA passed — finishing Shopify publish (draft product and images). | `waitingForShopify` from API |
| Scrape data not on the sheet yet — still running. | `staleCompleteHint` (RETRY, no Scrape Status yet) |
| No sheet row found for this URL… | `sheetHint` |
| Row has portal lookups but Scrape Status is not written yet… | `waitingHint` early |

API replaces the word **n8n** with **engine** in hints.

### Nudge lines (under progress bar)

| Phase | Text |
|-------|------|
| Mid run | Still working — QA and Shopify steps continue in the background. |
| Long run | Still running — you can leave this tab. Check History when the run finishes. |

### Removed for leadership demos

- Under URL: ~~Typical run: 3–6 minutes…~~ (hidden)
- ~~Creating product images (this often takes 3–5 minutes)…~~ → **Generating product images…**
- No user-facing “wait X minutes / every N seconds” in sticky bar, API hints, or timeout errors