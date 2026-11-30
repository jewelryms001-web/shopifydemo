# Product tab — run timer & messages (for demos)

## Sticky bar (while `running`)

| UI part | Meaning |
|---------|---------|
| **Timer** (`0:00` → `M:SS`) | Elapsed since Run started (`runStartedAt`) |
| **Stage line** (main text) | From `statusHint` or `stageMessageFromSheet` |
| **Progress bar** | Weighted steps: Queue → Scrape → Vision → AI copy → QA → Shopify |
| **Nudge** (second line) | After **2:30** and **4:00** — `slowRunNudge` |

### Stage line order (from sheet cells)

1. `Starting automation…` — no sheet data yet  
2. `Preparing sheet row and lookups…` — vendor on row  
3. `Reading competitor product page…` — Scrape Status set  
4. `Generating product images…` — image URL on row  
5. `Writing and checking listing copy…` — Title on row  
6. `Quality check complete` — QA PASS/FAIL  
7. `Publishing to Shopify…` — Shopify URL on row  

### Poll / API overrides (replaces stage line when applicable)

| Message | When |
|---------|------|
| Reading the competitor page to decide Men / Women / Kids… | Before start if audience ambiguous |
| Engine started at {time} — syncing sheet every few seconds | Right after webhook |
| Engine started — syncing sheet every few seconds (Refresh sheet if cells look stuck). | First poll tick |
| Quality check failed — finishing run… | QA failed |
| QA passed — finishing Shopify publish (draft product and images). | `waitingForShopify` from API |
| Sheet still shows pre-RETRY values… | `staleCompleteHint` |
| No sheet row found for this URL… | `sheetHint` |
| Row has portal lookups but Scrape Status is not written yet… | `waitingHint` early |

API replaces the word **n8n** with **engine** in hints.

### Nudge lines (under progress bar)

| After | Text |
|-------|------|
| 2:30 | Still working — QA and Shopify steps continue in the background. |
| 4:00 | Still running — you can leave this tab. Use Refresh sheet or History when the row updates. |

### Removed for leadership demos

- Under URL: ~~Typical run: 3–6 minutes. Image generation is often the longest step.~~ (hidden)
- ~~Creating product images (this often takes 3–5 minutes)…~~ → **Generating product images…**