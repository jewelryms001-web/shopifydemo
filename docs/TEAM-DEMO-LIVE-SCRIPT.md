# Live demo script — dual screen (portal + this file)

**Audience:** CEO, COO, sales, marketing (not backend). **Best case:** Everlane men’s shorts (or pre-picked PASS URL). **Do not:** n8n internals, known bugs, “we’re still fixing…”

**Product tab UI:** No “3–6 minutes” line under the URL. Sticky bar shows **timer** (`M:SS`) + **stage line** (e.g. “Reading competitor product page…”). After ~2:30 a second line may say “Still working — QA and Shopify steps continue…”

---

## 0. Before you share screen (5 sec)

“Thanks — I’ll show this live in about two minutes start to finish.”

---

## 1. Introduction (~45 seconds) — say slowly, 3 pauses

> Hi everyone — I’m **[Your name]**. **(pause)**
>
> I built the **portal** side of our **product automation** pipeline for the internal Shopify demo.
>
> **What you’ll see:** we take a **competitor product URL**, the portal **classifies** it using our **lookup and KMS rules**, and **pre-loads** the master **Google Sheet** with the right category, collection, and prompts — **before** automation runs.
>
> **Before we trigger a run**, we can **check** that mapping in the portal so we’re not guessing.
>
> Then the row moves through our **automation** to generate copy and images, passes **QA** checks for **accuracy and copyright-safe paraphrase**, and lands on **Shopify** when it’s clean.
>
> I’ll run one **men’s shorts** example end to end — then we’ll **refresh Shopify** and confirm the listing. **(pause)** Let me share the portal.

**Pacing:** ~120 words in 45 sec = calm. Pause after “I’m [name]”, after “before automation runs”, after “when it’s clean”.

---

## 2. On portal — Check, then Run (~30 sec)

**Do:** Paste URL → show **Check** row (collection, prompt, category) — one sentence only:

> “Here’s the URL — the portal already mapped it to **men’s shorts** and the right prompt. That’s the **validation gate** before we spend a run.”

**Click Run.** Immediately:

> “The run’s live — usually about **two minutes**. While it works, I’ll walk you through what’s happening on the sheet side in plain terms.”

---

## 3. Fill the ~2 minute gap — talk track (no n8n jargon)

Pick **3–4** of these (rotate; don’t rush all). **Pause 2 sec** between bullets.

| # | Say this (business language) |
|---|---------------------------|
| A | “Right now it’s **reading the product page** — title, images, variants — the same facts a merchandiser would note.” |
| B | “The **sheet row** we pre-filled is the **source of truth** for category and collection — so AI isn’t freelancing the product type.” |
| C | “**QA** is comparing generated title and description to the source so we **don’t copy** phrasing — that’s our **copyright guardrail**.” |
| D | “For **sales**, this is the same path we’d use in **batch** — check many URLs first, then only run what looks right.” |
| E | “When QA scores **pass**, the listing can publish to our **demo store** — you’ll see the product in Shopify in a moment.” |
| F | “Images in the run are tied to the **product views** workflow — what customers would see on the PDP.” |

**If someone asks a question mid-gap:**  
“Good question — let me finish this step and we’ll see it in the **QA line** in about a minute.” *(don’t deep-dive backend)*

**If silence feels long:** repeat **B** or **C** once, slower.

---

## 4. When results appear (~45 sec)

> “Run finished — **about [X] seconds**. **(pause)**
>
> **Scrape:** done. **QA:** **[PASS / score]** — that means copy met our **paraphrase** rules and category matched.
>
> **Images:** here on the row / preview. **(show, don’t read every field)**
>
> I’ll open **Shopify** — **refresh** — here’s the **live product**: title, type, variants aligned with what we checked in the portal.”

**One line value:**

> “That’s **one URL** from competitor site to **our store**, with **check-before-run** and **QA** in the middle.”

---

## 5. Close / handoff (~15 sec)

> “Happy to go deeper on **batch check** for your team or **what sales sees** before a run — we can keep the technical plumbing under the hood unless **[technical manager]** wants guardrails detail.”

---

## What NOT to say live

- n8n nodes, webhooks, Prisma, Render, sheet column letters  
- “Sometimes pants become shirts” / known Everlane edge cases  
- “We’re still building…”  
- Reading the whole checklist on screen  

---

## Parakeet **Instructions** (real call, if used)

```
Live product demo only. Short cues from TEAM-DEMO-PARAKEET-PACK. No code. If I stall during 2-min wait, remind me: sheet preload, QA paraphrase, batch value. No failure stories unless asked.
```

---

## Second screen layout

1. **This section 1** (intro) — top  
2. **Section 3 table** — middle (gap talk)  
3. **Section 4** — bottom (reveal)  
4. Optional: paste **exact Everlane men’s shorts URL** you’ll use  

---

## Pacing cheat sheet

| Phase | Target time |
|-------|-------------|
| Intro + share screen | 0:00–0:45 |
| Check + Run click | 0:45–1:15 |
| Gap talk | 1:15–3:00 |
| Results + Shopify | 3:00–4:00 |
| Close | 4:00–4:20 |

**Trick:** Speak **10% slower** than feels natural — leadership often won’t interrupt; pauses read as confidence.