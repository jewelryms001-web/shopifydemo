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
| **Stage line** (main text) | From `statusHint` or `stageMessageFromSheet` |
| **Progress bar** | Weighted steps: Queue → Scrape → Vision → AI copy → QA → Shopify |
| **Nudge** (second line) | Shown on long runs only — `slowRunNudge` (no time estimates in copy) |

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
| Engine started at {time} — syncing with the sheet | Right after webhook |
| Engine started — syncing with the sheet (use Refresh sheet if cells look stuck). | First poll tick |
| Quality check failed — finishing run… | QA failed |
| QA passed — finishing Shopify publish (draft product and images). | `waitingForShopify` from API |
| Sheet not updated yet — still working. | `staleCompleteHint` |
| No sheet row found for this URL… | `sheetHint` |
| Row has portal lookups but Scrape Status is not written yet… | `waitingHint` early |

API replaces the word **n8n** with **engine** in hints.

### Nudge lines (under progress bar)

| Phase | Text |
|-------|------|
| Mid run | Still working — QA and Shopify steps continue in the background. |
| Long run | Still running — you can leave this tab. Use Refresh sheet or History when the row updates. |

### Removed for leadership demos

- Under URL: ~~Typical run: 3–6 minutes…~~ (hidden)
- ~~Creating product images (this often takes 3–5 minutes)…~~ → **Generating product images…**
- No user-facing “wait X minutes / every N seconds” in sticky bar, API hints, or timeout errors