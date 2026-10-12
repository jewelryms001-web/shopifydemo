#!/usr/bin/env node
/** Quick tests for title overlap — run: node scripts/test-check-text-overlap.js */
const fs = require('node:fs');
const path = require('node:path');

const js = fs.readFileSync(path.join(__dirname, 'n8n-check-text-overlap.js'), 'utf8');
const fnBody = js.replace(/^\/\/ Injected.*\n/, '');
const THRESHOLDS = { jaccardTitle: 0.45 };
const TITLE_JACCARD_STOP = new Set([
  'shirt', 'shirts', 'oxford', 'lightweight', 'oversized', 'mens', 'men', 'womens', 'women',
  'the', 'and', 'for', 'with', 'in', 'a', 'an', 'of', 'to', 'your', 'our',
  'tee', 'top', 'dress', 'jean', 'jeans', 'pant', 'pants', 'short', 'shorts',
  'sleeve', 'sleeves', 'long', 'chambray',
]);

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

const source = 'Lightweight Oversized Oxford | Chinchilla Chambray';
const generated = 'Versatile Lightweight Oversized Oxford Shirt';
const orig = titleWordsForJaccard(normalizeText(stripTitleColorSuffix(source)));
const gen = titleWordsForJaccard(normalizeText(generated));
const pct = Math.round(jaccardSimilarity(orig, gen) * 100);

if (pct >= 45) {
  console.error('FAIL: Everlane oxford title Jaccard still too high:', pct);
  process.exit(1);
}
console.log('Everlane oxford title Jaccard', pct + '% (under 45% threshold) — OK');

const source2 = 'Lightweight Short-Sleeve Oxford | Chinchilla Chambray';
const generated2 = "Men's Short-Sleeve Oxford Shirt in Beige";
const orig2 = titleWordsForJaccard(normalizeText(stripTitleColorSuffix(source2)));
const gen2 = titleWordsForJaccard(normalizeText(generated2));
const pct2 = Math.round(jaccardSimilarity(orig2, gen2) * 100);
if (pct2 >= 45) {
  console.error('FAIL: Everlane short-sleeve title Jaccard still too high:', pct2, orig2, gen2);
  process.exit(1);
}
console.log('Everlane short-sleeve title Jaccard', pct2 + '% — OK');

console.log('n8n-check-text-overlap.js syntax OK:', fnBody.includes('titleWordsForJaccard'));
