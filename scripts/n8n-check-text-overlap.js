// Injected into n8n Check text overlap node
const THRESHOLDS = {
  maxConsecutiveWords: 7,
  phraseOverlapPercent: 25,
  jaccardTitle: 0.45,
  jaccardDescription: 0.50,
};

/** Product-type words that must repeat in an accurate title — ignore for title Jaccard only. */
const TITLE_JACCARD_STOP = new Set([
  'shirt', 'shirts', 'oxford', 'lightweight', 'oversized', 'mens', 'men', 'womens', 'women',
  'the', 'and', 'for', 'with', 'in', 'a', 'an', 'of', 'to', 'your', 'our',
  'tee', 'top', 'dress', 'jean', 'jeans', 'pant', 'pants', 'short', 'shorts',
  'sleeve', 'sleeves', 'long', 'chambray',
  // Outerwear — factual type/fabric words repeat in any accurate paraphrase title
  'jacket', 'jackets', 'coat', 'coats', 'outerwear', 'field', 'utility', 'chore',
  'cotton', 'organic', 'twill', 'denim', 'wool', 'linen', 'nylon', 'polyester',
  'hoodie', 'hoodies', 'parka', 'bomber', 'blazer', 'blazers', 'windbreaker', 'trench', 'puffer',
  'stretch', 'beige', 'birch', 'single', 'breasted', 'lined',
  // Sweaters — factual type/yarn/neckline words repeat in accurate paraphrase titles
  'sweater', 'sweaters', 'cashmere', 'merino', 'crew', 'knit', 'knitwear', 'pullover',
  'cardigan', 'slim', 'stripe', 'striped', 'wool', 'fleece', 'rollneck', 'turtleneck',
  'neck',
  // Puffer / insulated outerwear — factual in any accurate paraphrase
  'puffers', 'padded', 'insulated', 'insulation', 'down', 'fill', 'hood', 'hooded',
  'detachable', 'removable', 'recycled', 'repellent', 'resistant', 'water',
  'welt', 'snaps', 'snap', 'zipper', 'zip', 'drawcord', 'drawcords', 'cuffs',
  'funnel', 'internal', 'adjustable', 'pfc', 'free', 'materials', 'pockets', 'pocket',
  'warm', 'warmth', 'heat', 'lofty', 'black', 'cloud', 'short',
]);

function stripTitleColorSuffix(title) {
  return String(title || '')
    .split('|')[0]
    .split('–')[0]
    .split('—')[0]
    .trim();
}

function titleWordsForJaccard(words) {
  return words.filter((w) => !TITLE_JACCARD_STOP.has(w));
}

function normalizeText(t) {
  return String(t || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/[^\w\s]/g, ' ')
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

function jaccardSimilarity(wordsA, wordsB) {
  const setA = new Set(wordsA);
  const setB = new Set(wordsB);
  if (setA.size === 0 && setB.size === 0) return 0;
  let inter = 0;
  for (const w of setA) if (setB.has(w)) inter++;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : inter / union;
}

function maxConsecutiveWordMatch(orig, gen) {
  let max = 0;
  for (let i = 0; i < orig.length; i++) {
    for (let j = 0; j < gen.length; j++) {
      let k = 0;
      while (i + k < orig.length && j + k < gen.length && orig[i + k] === gen[j + k]) k++;
      if (k > max) max = k;
    }
  }
  return max;
}

function phraseOverlapPercent(origWords, genWords, n) {
  if (genWords.length < n || origWords.length < n) return 0;
  const origText = origWords.join(' ');
  let matched = 0;
  let total = 0;
  for (let i = 0; i <= genWords.length - n; i++) {
    total++;
    const phrase = genWords.slice(i, i + n).join(' ');
    if (origText.includes(phrase)) matched++;
  }
  return total === 0 ? 0 : Math.round((matched / total) * 100);
}

/** Competitor text only — never Title/Description columns (those hold our AI listing after QA). */
function competitorSource(row) {
  let title = String(row['Source Title'] || row.scraped_competitor_title || '').trim();
  let desc = String(row['Source Description'] || row.scraped_raw_description || '').trim();

  try {
    const scraped = $('Apply scraped data').first().json;
    if (!title) {
      title = String(scraped.scraped_competitor_title || scraped['Source Title'] || '').trim();
    }
    if (!desc) {
      desc = String(scraped.scraped_raw_description || scraped['Source Description'] || '').trim();
    }
  } catch {
    /* scrape branch did not run */
  }

  try {
    const fresh = $('Re-read sheet after scrape').first().json;
    if (!title) title = String(fresh['Source Title'] || '').trim();
    if (!desc) desc = String(fresh['Source Description'] || '').trim();
  } catch {
    /* no scrape re-read this run */
  }

  if (!title && !desc) {
    throw new Error(
      'Check text overlap: missing Source Title/Description — re-scrape this URL or paste competitor text in Source columns. Do not compare against generated Title/Description.',
    );
  }

  return { title, desc };
}

const row = $('Active product row').first().json;
const aiRaw = $('AI write listing').first().json;
let text = aiRaw.output?.[0]?.content?.[0]?.text || aiRaw.text || '';
text = String(text).replace(/```json|```/g, '').trim();
let listing;
try {
  listing = JSON.parse(text);
} catch (e) {
  throw new Error(`Cannot parse AI write listing for overlap check: ${text.slice(0, 200)}`);
}

const source = competitorSource(row);
const originalTitle = stripTitleColorSuffix(source.title);
const originalDesc = source.desc;
const generatedTitle = listing.title || '';
const generatedDesc = listing.description_html || listing.description || '';

const origTitleW = normalizeText(originalTitle);
const origDescW = normalizeText(originalDesc);
const genTitleW = normalizeText(generatedTitle);
const genDescW = normalizeText(generatedDesc);

const titleJaccard = Math.round(
  jaccardSimilarity(titleWordsForJaccard(origTitleW), titleWordsForJaccard(genTitleW)) * 100,
);
const descJaccard = Math.round(jaccardSimilarity(origDescW, genDescW) * 100);
const titlePhrase = phraseOverlapPercent(origTitleW, genTitleW, 4);
const descPhrase = phraseOverlapPercent(origDescW, genDescW, 5);
const maxConsecutive = Math.max(
  maxConsecutiveWordMatch(origTitleW, genTitleW),
  maxConsecutiveWordMatch(origDescW, genDescW),
);

const reasons = [];
if (maxConsecutive >= THRESHOLDS.maxConsecutiveWords) {
  reasons.push(`${maxConsecutive} consecutive words match source (limit ${THRESHOLDS.maxConsecutiveWords - 1})`);
}
if (descPhrase >= THRESHOLDS.phraseOverlapPercent) {
  reasons.push(`Description 5-word phrase overlap ${descPhrase}% (limit ${THRESHOLDS.phraseOverlapPercent - 1}%)`);
}
if (titlePhrase >= THRESHOLDS.phraseOverlapPercent) {
  reasons.push(`Title 4-word phrase overlap ${titlePhrase}%`);
}
if (titleJaccard / 100 >= THRESHOLDS.jaccardTitle) {
  reasons.push(`Title Jaccard word overlap ${titleJaccard}%`);
}
if (descJaccard / 100 >= THRESHOLDS.jaccardDescription) {
  reasons.push(`Description Jaccard word overlap ${descJaccard}%`);
}

const overlap_fail = reasons.length > 0;
const overlap_percent = Math.max(descPhrase, titlePhrase, descJaccard, titleJaccard);

return [{
  json: {
    listing,
    overlap_source_title: originalTitle.slice(0, 200),
    overlap_source_description: originalDesc.slice(0, 6000),
    overlap_source_desc_len: originalDesc.length,
    overlap_title_jaccard_pct: titleJaccard,
    overlap_desc_jaccard_pct: descJaccard,
    overlap_title_phrase_pct: titlePhrase,
    overlap_desc_phrase_pct: descPhrase,
    overlap_max_consecutive_words: maxConsecutive,
    overlap_percent,
    overlap_fail,
    overlap_reasons: reasons,
    overlap_summary: overlap_fail ? reasons.join('; ') : 'OK — sufficient paraphrase',
  },
}];
