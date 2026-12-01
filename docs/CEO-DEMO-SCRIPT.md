# CEO / leadership demo script (portal + SVRN)

**Delivery:** ~3 pauses per block, slightly slower than normal.

**Demo SKU (pass):** SVRN pleated jacket — e.g.  
`https://www.svrn.com/products/homme-plisse-issey-miyake-slant-cargo-blouson-in-shadow-navy-fw26-svrn`

**Fail SKU (optional):** Everlane raglan henley — e.g.  
`https://www.everlane.com/products/f-t-crb-rag-hen-grstn` (accuracy fail ~85 with overlap OK)

**Related docs:** [PRODUCT-TAB-RUN-MESSAGES.md](./PRODUCT-TAB-RUN-MESSAGES.md)

---

## Part 1 — Opening (30–45 sec)

Hi everyone — I'm **Showrav Karmakar**. *(pause)*

We built this **portal** for our internal **Shopify product automation** tool. It sits in front of our automation engine and our **KMS** — knowledge management for categories, collections, and prompts. *(pause)*

Today I'll run one product **end to end** — a men's outerwear example from a competitor — then **refresh Shopify** so you can see the **live draft listing**. *(pause)*

Let me share the portal.

---

## Part 2 — What the system does (60–90 sec, before paste URL)

Here's the flow in plain terms. *(pause)*

We paste a **competitor product URL**. The portal uses **lookup and KMS rules** to classify the product — vendor, category, collection, variant profile, and the right **prompt pack** — **before** automation runs. *(pause)*

**Check URLs** is our gate: we confirm that mapping on screen so we're **not guessing** before we spend time on images and copy. *(pause)*

After we run, the engine **scrapes** the page — title, description, variants, colors, and **image addresses**. We use the reference image for **AI vision**, then **regenerate storefront views** — front and side mannequin views — and a **material close-up** from the real competitor photo with a **CDN crop**, not a fake fabric render. *(pause)*

Images go to our **CDN** (**Cloudinary** in production). Then we **write listing copy** with category-specific prompts, run **text overlap** against the competitor source, and **AI QA scoring** — we need **90+** to publish. *(pause)*

If QA passes, we **build the Shopify product** — create product, variants, stock, collection, upload images by URL, and write the **Shopify product link** back to the sheet. *(pause)*

**Competitor URL → portal check → scrape → images → copy and QA → Shopify**, with **quality gates in the middle.**

---

## Part 3 — SVRN happy path (live)

### 3a — Paste URL + Check URLs

I'm using this **SVRN** jacket URL — men's **pleated outerwear**. *(paste)*

**Check URLs** first. *(click)*

Mapped to **men's jacket / outerwear**, the right **collection**, and **mens-outerwear QA** prompt. KMS adds **retailer rules** — no designer names in copy, paraphrase the one-line spec. *(pause)*

### 3b — Start run

**URL is in — portal mapped it to men's jacket, outerwear, and the right prompt. That's our gate before we trigger the run.** *(pause)*

Starting now — typically **about two minutes** for a full pass. *(Run)*

### 3c — Scrape (~15–25 sec)

It's **pulling the product page** — title, description, variants, **hero image link**. Sticky bar: **KMS** and **scrape**.

### 3d — Image phase (~45–90 sec)

Point at sticky bar + **Front / Side / Material** tabs (~12s steps while URLs are pending).

| Time | Tab | Say |
|------|-----|-----|
| ~0–15s | Front | Front mannequin — AI uses competitor photo as reference, neutral form. |
| ~15–30s | Side | Side profile — front, side, and fabric on the PDP. |
| ~30–45s | Material | Material: real scrape photo on CDN with **center crop** — pleats are texture, not stripes. |
| ~45–60s | — | Three CDN URLs on the row; **copy and QA wait until images are done**. |
| ~60–90s | — | Images are the slowest step; portal keeps polling. |

**If copy hasn't started:** We **gate copy on images** so text matches what we publish.

### 3e — Copy + QA (~20–40 sec)

AI listing from prompt pack → **overlap** vs **source only** → **QA score**. **90+** and overlap clean = pass.

### 3f — PASS

Done — scrape complete, QA **PASS**. Show **preview** (front, side, material).

### 3g — Shopify

Open Shopify, refresh — **live draft** matches portal.

### 3h — Close

**Competitor URL → check in portal → images and QA → Shopify**, with **KMS and quality gates** in the middle.

---

## Part 4 — Portal on failure

- **QA FAIL** or **FAIL_COPY**
- **AI score** (e.g. 85 accuracy, 60–70 copy)
- **Issues** — may show **OK — sufficient paraphrase** on **85 accuracy** (overlap passed, facts wrong)
- **Outcome panel** on Product tab; no Shopify URL if gate failed

---

## Part 5 — Fail script (confident tone)

### Type A — FAIL_COPY / overlap

This is the **copyright gate**, not a broken pipeline. We block near-duplicate designer wording. *(pause)*

**Fix:** **Check URLs** → refresh KMS / retailer facts → **Batch run RETRY** on same row. We don't turn QA off.

### Type B — Score 85, overlap OK (accuracy)

Overlap is clean. **85** = factual mismatch — e.g. **blouse** on a **henley**, or **stripes** on **solid pleated navy**. *(pause)*

**Fix:** **Check URLs** (henley / SVRN guards) → **RETRY** → target **90+**.

### Backup on stage

If RETRY fails live: show **History** PASS + Shopify, or explain production merchandising RETRY loop.

---

## Part 6 — One fail vs two fail beats

| Strategy | Time | Flow |
|----------|------|------|
| **One fail beat (recommended ~12 min)** | Short | SVRN PASS → 30s fail story + screenshot/History → Type B + RETRY verbally |
| **Two fail beats (~18–20 min)** | Long | SVRN PASS → henley live fail + RETRY |
| **One live fail only** | Medium | SVRN PASS → one henley RETRY |

**Second case intro (if live):**  
"Same portal, same engine, different SKU — failure at eighty-five and recovery **without** bypassing QA."

---

## Part 7 — ImgBB node names in n8n

Canvas may show **Download ImgBB for Shopify** / **Reuse ImgBB image**. **Production hosts on Cloudinary.** Those nodes pass **Cloudinary URLs** to Shopify — **legacy labels**. Do not rename or rewire on demo day.

---

## Part 8 — Timing cheat sheet

| Phase | Typical |
|-------|---------|
| Intro + KMS | 2–3 min |
| Check URLs + Run | 30 sec |
| Scrape | 15–30 sec |
| Images | 45–90 sec |
| Copy + QA + Shopify | 30–60 sec |
| Fail + RETRY (optional) | +2 min |

---

## Part 9 — Printable order

1. Intro — portal, KMS, gates  
2. SVRN URL → **Check URLs**  
3. **Run** — scrape → images (front → side → material → CDN) → copy/QA  
4. PASS → preview → Shopify  
5. Close line  
6. *(Optional)* Fail → Check URLs → **RETRY** → or History backup  