# Team demo — Parakeet AI context pack (developer: full tool build)

**Use:** Upload this file (or export to PDF) in Parakeet **Documents**. Paste the **Session instructions** block into **Instructions** when you create a mock session.

**Audience:** CEO, COO, marketing, sales, internal stakeholders. One technical manager may ask AI, guardrails, security — not deep full-stack.

**Your role:** You built the portal and lookup/automation side; others own marketing, sales, and client benefits narrative.

---

## Session instructions (paste into Parakeet, ~500 chars)

```
I am the developer presenting our Shopify product automation tool to leadership (CEO, COO, sales, marketing). Answers must be short, non-jargon, business-first. Use my uploaded FAQ. When asked about failures, explain what went wrong in plain English and what we fixed. If asked backend detail, give one sentence then pivot to customer/outcome. Technical manager questions: AI pipeline, QA guardrails, data security — stay high-level, no code. Tone: confident, team player, not defensive.
```

---

## 1. Elevator pitch (30 seconds)

**What is it?**  
A web **portal** where we paste competitor product URLs (e.g. Everlane, Fashion Nova). The system **classifies** the product (women’s pants vs shirt vs jacket), picks the **right AI prompt and Shopify presets**, runs automation through **n8n**, and writes results to our **Google Sheet** pilot — then to **Shopify** when QA passes.

**Why it matters to the business:**  
Cuts manual spreadsheet work and wrong product types (e.g. pants listed as shirts). Faster, more consistent listings for the demo store and client pilots. **Batch mode** checks many URLs before a run so sales/marketing see what will run before we spend time and AI cost.

**What I built:**  
The **portal** (Product tab, Batch tab, Lookups admin), **classification rules** (KMS/lookup tables), integration hooks for **n8n + Sheets**, run history on **Postgres**, and fixes when real URLs failed QA or mis-routed.

**What I did not own alone:**  
n8n workflow JSON, Shopify store policy, marketing copy strategy, and client-facing sales deck — team collaboration.

---

## 2. Executive Q&A (CEO / COO / sales / marketing)

### Q: What problem does this solve for us?
**A:** We were manually guessing product type, size/color presets, and AI prompts from competitor pages. Mistakes caused **failed QA**, wrong Shopify collections, and rework. The portal **pre-loads** the sheet row with the right category, collection, prompt ID, and variant preset before automation runs.

### Q: Who uses it today?
**A:** QA testers and ops on the **portal** (Product single URL, **Batch** for up to dozens of URLs). Leadership can think of it as the **control panel** in front of the existing sheet + n8n engine.

### Q: What does “success” look like?
**A:** Scrape completes, **QA PASS** (score ~90), product appears on the **demo Shopify** store with correct type and copy that is **legally safe** (paraphrased, not copied from the source site).

### Q: What does “failure” look like to the business?
**A:** **QA FAIL** or **FAIL_COPY** — title/description too similar to the source (copyright risk) or factually wrong (e.g. calling a **jacket** a **T-shirt**). Batch shows this **before** or **after** run so we can retry without publishing bad listings.

### Q: Why Everlane so often in testing?
**A:** Short product codes in URLs and “Store type” on the page (e.g. “Sweaters”) confuse simple keyword rules. We added **Everlane-specific hints** so tanks, caftans, pants, blazers route correctly — that’s ongoing tuning, not a one-time setup.

### Q: Can non-technical people use it?
**A:** Yes for **Batch Check**: paste URLs, see inferred **Women/Men**, collection, and prompt. **Run** still needs login and configured live services (sheet, n8n). Marketing can review **Check** output without reading code.

### Q: What’s the ROI story?
**A:** (Adjust with your team’s numbers.) Fewer failed runs, less manual sheet editing, faster pilot listings. One fix (e.g. pants using **shirt** size presets) prevented dozens of wrong variants on batch runs.

### Q: What are we not promising yet?
**A:** Fully unattended “upload any site with zero errors.” We still need **peek** quality from product pages and occasional rule updates for new slug patterns. Multi-tenant and full client self-serve are roadmap items.

### Q: How does this help internal clients / sales?
**A:** Sales can show **live Shopify links** after PASS. Batch gives a **status table** (complete / failed / timing). Lookups tab shows **why** a URL mapped to a given collection — builds trust in the pilot.

### Q: What did we ship recently (examples)?
**A:** Pants → **uk-trousers** presets (not shirts); Everlane **tank → tees**, **caftan → tops**; **long liner** and **blazer** copy guardrails; **barrel pant** paraphrase hints; batch **sync** and history improvements. (Name 2–3 your audience cares about, not every PR.)

---

## 3. “Wrong preload values” — explain simply

### Q: What are “preload values”?
**A:** Before n8n runs, the portal writes **starter fields** on the sheet row: Vendor, Product category, Collection, **Prompt ID**, **Variant preset ID**, disclosures, etc. Think of it as **auto-filling the row** from the URL + page title/description.

### Q: What goes wrong?
**A:** (1) **Wrong bucket** — e.g. pants classified as shirts → wrong QA prompt and **uk-shirts** sizes. (2) **Scrape noise** — Everlane “Store type: Sweaters” made tanks look like sweaters. (3) **Stale database** — portal had old lookup tables in Postgres until re-seed. (4) **Bad title in peek** — rare pages pollute classification until slug rules win.

### Q: How do we catch it before spending a run?
**A:** **Batch Check / validate** — shows Collection → prompt per URL. **Lookups preview** on Product tab. Failed runs stay in **History** with QA reason (FAIL_COPY, wrong product type).

### Q: How do we fix it?
**A:** Update **lookup maps** (CSV + optional DB seed), **Everlane slug hints**, and **prompt extra facts** for paraphrase. Redeploy portal; re-run Check. No need for leadership to touch spreadsheets.

---

## 4. Failure cases — stories for the room (plain English)

| What they saw | What actually happened | Fix (one line) |
|---------------|------------------------|----------------|
| Pants batch had **shirt** sizes | “First UK preset” fallback was **uk-shirts** | **uk-trousers** + bottoms detection |
| Linen **tank** → sweater QA | Page said Store type **Sweaters** | Tank/caftan slug hints; ignore sweater keyword for tanks |
| **Long liner** → “long T-shirt” QA fail | “Crew neck” in peek matched **tee** rules | **long-liner** → outerwear + copy facts |
| **Blazer** FAIL_COPY 60% | Title mirrored Everlane wording | Blazer paraphrase rules in prompt |
| **Barrel pant** FAIL_COPY 65% | Title overlap “Barrel-Leg Trousers…” | Bottoms copy facts + f-btm/**pnt** slug |
| Batch row “stuck running” | Sheet sync lag | Batch item terminal state + sync (merged earlier) |

**If asked “were these bugs?”**  
**A:** Mostly **classification and copy rules**, not server crashes. We tighten rules as we see real URLs from brands we care about.

---

## 5. Technical manager — light Q&A (AI, guardrails, security)

### Q: Where does AI run?
**A:** **n8n workflow** does scrape, copy generation, QA scoring, Shopify steps. Portal can optionally generate **product images/views** when API keys are set (Gemini/OpenAI/etc.) — separate from core listing flow.

### Q: What are “guardrails”?
**A:** (1) **Lookup** forces product type before prompt. (2) **Prompt library** per garment (tee vs trouser vs outerwear QA). (3) **QA step** scores copy — **FAIL_COPY** if too much text matches source (e.g. 6+ consecutive words). (4) **Everlane facts** appended to prompts: forbidden phrases, correct garment names. (5) Run stops or flags FAIL so bad copy doesn’t silently publish.

### Q: Security — secrets and data?
**A:** **.env** on server (Render): DB, n8n webhook secret, Google service account — **not in git**. Portal **login** for QA users (Postgres). Webhook protected by **shared secret**. Competitor URLs and sheet data are operational data — treat Postgres and Sheet permissions as production access.

### Q: Can the AI hallucinate wrong products?
**A:** Yes if preload is wrong — that’s why **Check** and QA exist. We prioritize **rules + QA score** over blind trust in the model.

### Q: Postgres vs local files?
**A:** Production uses **Render Postgres** for users, jobs, batches, history. Lookup tables can live in DB (seeded from CSV) with CSV fallback if DB row missing.

### Q: Do we log PII?
**A:** QA tester accounts (email). Product URLs and sheet snapshots for runs — internal ops. No special consumer PII collection beyond what’s on public product pages.

### Q: What would you improve next?
**A:** Stronger **batch validate** messaging for sales; lookup **versioning** when KMS updates; maybe reduce dependence on Everlane store-type peek text.

*(Do not volunteer stack dumps, Prisma, or Node versions unless asked.)*

---

## 6. Questions you might get — short answers

| Question | Short answer |
|----------|----------------|
| Are you the only developer? | I built the **portal and lookup** side; workflow/sheet ops are shared with the team. |
| Timeline? | Iterative — fixes ship as batch failures teach us new URL patterns. |
| Competitors? | Internal tool for **our** sheet + Shopify pilot, not a SaaS pitch unless leadership says so. |
| Uptime / Render? | Hosted on **Render**; deploys from **main**; depends on n8n cloud + Google APIs. |
| Cost? | n8n runs, AI API usage per product, hosting — ask ops for monthly if CEO asks numbers. |
| Wrong preload who fixes? | Developer updates lookup/hints; ops **re-run** after deploy. |

---

## 7. What NOT to say in the room

- Long explanation of **better-sqlite3**, Node 22, Prisma migrations.
- Reading **PR numbers** unless someone asks what shipped.
- Blaming marketing/sales for bad URLs — say “we added rules for that pattern.”
- Promising **100%** automation accuracy.

---

## 8. Mock practice prompts (ask a friend or Parakeet mock)

1. “In one minute, what did you build?”
2. “Give an example where the tool failed and what you did.”
3. “Why should sales care about Batch Check?”
4. “What are guardrails on AI copy?”
5. “Is customer data safe?”
6. “What’s wrong preload values?”
7. “Do you need more people?”
8. “What’s the bottleneck now — tech or process?”
9. “Everlane — why so many fixes?”
10. “What would you show live in 5 minutes?” (Product URL → Check row → optional History PASS link)

---

## 9. Optional second upload: one-page project facts

**Name:** Shopify product automation portal (shopifydemo repo)  
**Tabs:** Product (single URL), Batch (many URLs), Lookups (admin maps), Connect, History/Analytics  
**Integrations:** Google Sheet Master_Sheetv1, n8n webhook, Shopify demo store  
**Your work:** Lookup enrichment, Everlane slug hints, batch sync, uk-trousers/pants/outerwear routing, QA-oriented prompt facts  

---

*Export this file to PDF for Parakeet Documents if the tool prefers PDF. Keep resume separate in Resume slot.*