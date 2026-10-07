/** On-screen words. Change these, then run npm run render. */
export const DEMO_URL = "https://shopifyproadd.onrender.com/register";

export const COPY = {
  brand: "Quantanite",
  eyebrow: "AI + human intelligence, orchestrated",
  title: "Shopify Product Add Automation",
  catalog: "Men’s, women’s, and kids’ apparel and accessories",
  jobKicker: "The job",
  jobLead: "One product URL, or a batch of URLs.",
  jobBatch: "A batch runs the same pipeline once per URL. Time scales with the batch size.",
  jobMinute: "One product becomes a live Shopify draft in about a minute.",
  sampleUrl: "your-store.com/products/linen-shirt",
  batchUrls: [
    "your-store.com/products/linen-shirt",
    "your-store.com/products/kids-hoodie",
    "your-store.com/products/leather-belt",
  ],
  pipelineKicker: "Pipeline",
  infraKicker: "Where it lives",
  infraTitle: "Quantanite isolated infrastructure",
  infraBody: "The portal, the run, and the data stay inside that boundary.",
  infraPills: ["Portal", "Run", "Data"],
  closeLead: "Check the demo link below.",
} as const;

export const STEPS = [
  {
    n: "01",
    title: "Quantanite portal",
    body: "Paste one product URL, or load a batch, and start the run.",
  },
  {
    n: "02",
    title: "Scrape",
    body: "Pull the title, variants, images, and source copy from the page.",
  },
  {
    n: "03",
    title: "Image and background removal",
    body: "A clean product shot, ready for your catalog.",
  },
  {
    n: "04",
    title: "AI copy",
    body: "Listing copy must reach a QA score of 90.",
  },
  {
    n: "05",
    title: "Human review",
    body: "A QA fail goes to a person before anything is published.",
  },
  {
    n: "06",
    title: "Shopify publish",
    body: "The draft is published to Shopify. The sheet writes back. A snapshot is stored in the database.",
  },
] as const;
