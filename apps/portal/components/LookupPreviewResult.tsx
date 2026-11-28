'use client';

import type { ReactNode } from 'react';
import { LOOKUP_PREVIEW_SECTIONS } from '@/lib/lookup-preview-fields';
import { collectLookupAlignmentIssues, lookupFieldHighlights } from '@/lib/lookup-alignment-warnings';
import { LookupCollapsible } from './LookupCollapsible';
import styles from './portal.module.css';

type Matched = {
  detectedFromUrl?: string | null;
  audienceGender?: string | null;
  audienceSource?: string;
  genderAmbiguous?: boolean;
  productTypeRule?: Record<string, string> | null;
  usedUrlCategoryHint?: boolean;
  collectionRule?: Record<string, string> | null;
  shopifyCategoryGid?: string;
  shopifyCategoryName?: string;
  shopifyCategoryPath?: string;
  taxonomySource?: string;
  taxonomyIndexScore?: number | null;
  searchText?: string;
  taxonomySearchText?: string;
  vendor?: { domain?: string; vendor?: string } | null;
  variantPresetId?: string;
  promptId?: string;
  disclosurePresetId?: string;
  everlaneSlugTokens?: string[];
  urlHintReason?: string;
  ruleKeywordInUrl?: string;
  ruleKeywordInTitle?: string;
  categoryFromDescription?: boolean;
};

type InputsUsed = {
  title?: string;
  description?: string;
  descriptionCharCount?: number;
  peekDescriptionCap?: number;
  titleFromPeek?: boolean;
  descriptionFromPeek?: boolean;
};

type Props = {
  starterPack: Record<string, string>;
  matched: Matched;
  title?: string;
  missingKeys?: string[];
  missingCriticalKeys?: string[];
  inputsUsed?: InputsUsed;
  lookupSource?: 'db' | 'csv';
};

function displayValue(key: string, pack: Record<string, string>, matched: Matched): string {
  if (key === 'Shopify Category') {
    const gid = pack['Shopify Category'] || matched.shopifyCategoryGid || '';
    const name = matched.shopifyCategoryName || '';
    if (name && gid) return `${name} · ${gid}`;
    return gid || name || '';
  }
  if (key === 'Product category') {
    return pack['Product category'] || pack.Type || '';
  }
  if (key === 'Type') {
    return pack.Type || pack['Product category'] || '';
  }
  if (key === 'Prompt ID') {
    return pack['Prompt ID'] || matched.promptId || '';
  }
  if (key === 'Variant preset ID') {
    return pack['Variant preset ID'] || matched.variantPresetId || '';
  }
  if (key === 'Disclosure preset ID') {
    return pack['Disclosure preset ID'] || matched.disclosurePresetId || '';
  }
  return pack[key] || '';
}

function isLongPromptKey(key: string) {
  return key.startsWith('Prompt ') && key !== 'Prompt ID';
}

function ChainRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'error' | 'warn';
}) {
  return (
    <div
      className={`${styles.lookupChainCell}${
        tone === 'error' ? ` ${styles.lookupChainBad}` : tone === 'warn' ? ` ${styles.lookupChainWarn}` : ''
      }`}
    >
      <span className={styles.lookupChainLabel}>{label}</span>
      <span className={styles.lookupChainValue}>{value}</span>
    </div>
  );
}

function highlightKeywordsInText(text: string, keywords: string[]) {
  const kws = [...new Set(keywords.map((k) => k.trim().toLowerCase()).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  if (!kws.length) return text;
  const lower = text.toLowerCase();
  const parts: { start: number; end: number; kw: string }[] = [];
  for (const kw of kws) {
    let idx = 0;
    while (idx < lower.length) {
      const at = lower.indexOf(kw, idx);
      if (at < 0) break;
      parts.push({ start: at, end: at + kw.length, kw });
      idx = at + kw.length;
    }
  }
  if (!parts.length) return text;
  parts.sort((a, b) => a.start - b.start);
  const merged: typeof parts = [];
  for (const p of parts) {
    const last = merged[merged.length - 1];
    if (last && p.start < last.end) continue;
    merged.push(p);
  }
  const nodes: ReactNode[] = [];
  let cursor = 0;
  merged.forEach((p, i) => {
    if (p.start > cursor) nodes.push(text.slice(cursor, p.start));
    nodes.push(
      <mark key={`${p.kw}-${i}`} className={styles.lookupKeywordHit}>
        {text.slice(p.start, p.end)}
      </mark>,
    );
    cursor = p.end;
  });
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function SectionFields({
  pack,
  matched,
  sectionKeys,
  fieldHighlights,
}: {
  pack: Record<string, string>;
  matched: Matched;
  sectionKeys: readonly string[];
  fieldHighlights: Record<string, 'error' | 'warn'>;
}) {
  return (
    <dl className={styles.lookupDl}>
      {sectionKeys.map((key) => {
        const value = displayValue(key, pack, matched).trim();
        const empty = !value;
        const hi = fieldHighlights[key];
        return (
          <div
            key={key}
            className={`${styles.lookupDlRow}${empty ? ` ${styles.lookupDlRowMissing}` : ''}${
              hi === 'error' ? ` ${styles.lookupDlRowError}` : hi === 'warn' ? ` ${styles.lookupDlRowWarn}` : ''
            }`}
          >
            <dt>{key}</dt>
            <dd>
              {empty ? (
                <span className={styles.lookupMissing}>— empty —</span>
              ) : isLongPromptKey(key) ? (
                <span className={styles.lookupPromptText} title={value}>
                  {value}
                </span>
              ) : key === 'Shopify Category' && matched.shopifyCategoryPath ? (
                <>
                  <span className={styles.lookupTaxName}>{matched.shopifyCategoryName || value}</span>
                  <span className={styles.lookupTaxPath}>{matched.shopifyCategoryPath}</span>
                  {pack['Shopify Category'] && (
                    <code className={styles.lookupMono}>{pack['Shopify Category']}</code>
                  )}
                  {matched.taxonomySource && (
                    <span className={styles.lookupPill}>source: {matched.taxonomySource}</span>
                  )}
                </>
              ) : (
                value
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function LookupPreviewResult({
  starterPack,
  matched,
  title = 'Starter pack preview (written on Run)',
  missingKeys = [],
  missingCriticalKeys = [],
  inputsUsed,
  lookupSource,
}: Props) {
  const pack = starterPack;
  const alignment = collectLookupAlignmentIssues(pack, matched, missingCriticalKeys);
  const fieldHighlights = lookupFieldHighlights(pack, matched, missingCriticalKeys);
  const nonCriticalEmpty =
    missingKeys.length > 0
      ? missingKeys.filter((k) => !missingCriticalKeys.includes(k))
      : [];
  const hasProblems = alignment.some((i) => i.severity !== 'info') || nonCriticalEmpty.length > 0;

  const urlKeywords = [
    ...(matched.everlaneSlugTokens || []),
    matched.productTypeRule?.keyword,
    matched.collectionRule?.keyword,
    matched.productTypeRule?.shopify_taxonomy_keyword,
    matched.ruleKeywordInUrl,
  ].filter(Boolean) as string[];

  const inputWarnings: string[] = [];
  if (!inputsUsed?.title) {
    inputWarnings.push(
      'No title used — add title or Run with peek so dress/jeans/shirt rules can match.',
    );
  }
  if (matched.genderAmbiguous) {
    inputWarnings.push('URL gender ambiguous — choose Men/Women before Run.');
  }

  return (
    <div className={styles.lookupPreviewResult}>
      <div className={styles.lookupPreviewHead}>
        <h3 className={styles.lookupSubheading}>{title}</h3>
        {lookupSource && (
          <span className={styles.lookupPill}>KMS source: {lookupSource === 'db' ? 'Postgres' : 'CSV'}</span>
        )}
      </div>

      <LookupCollapsible
        title={hasProblems ? 'Alignment & issues' : 'Alignment'}
        badge={hasProblems ? `${alignment.filter((i) => i.severity !== 'info').length + nonCriticalEmpty.length} to review` : 'OK'}
        defaultOpen={hasProblems || inputWarnings.length > 0}
        tone={alignment.some((i) => i.severity === 'error') ? 'danger' : hasProblems ? 'warn' : 'default'}
      >
        {alignment.length === 0 && inputWarnings.length === 0 && nonCriticalEmpty.length === 0 ? (
          <p className={styles.lookupOk}>Core fields align — collection, prompts, variants, and disclosures match the same product family.</p>
        ) : (
          <ul className={styles.lookupIssueList}>
            {alignment.map((issue) => (
              <li
                key={issue.message}
                className={
                  issue.severity === 'error'
                    ? styles.lookupIssueError
                    : issue.severity === 'warn'
                      ? styles.lookupIssueWarn
                      : styles.lookupIssueInfo
                }
              >
                {issue.message}
              </li>
            ))}
            {inputWarnings.map((w) => (
              <li key={w} className={styles.lookupIssueWarn}>
                {w}
              </li>
            ))}
            {nonCriticalEmpty.length > 0 && (
              <li className={styles.lookupIssueInfo}>Also empty: {nonCriticalEmpty.join(', ')}</li>
            )}
          </ul>
        )}
      </LookupCollapsible>

      <LookupCollapsible title="Lookup chain" badge="category → store → AI → care" defaultOpen={hasProblems}>
        <div className={styles.lookupChain}>
          <ChainRow
            label="Product category"
            value={pack['Product category'] || pack.Type || '—'}
            tone={fieldHighlights['Product category']}
          />
          <span className={styles.lookupChainArrow} aria-hidden>
            →
          </span>
          <ChainRow label="Collection" value={pack.Collection || '—'} tone={fieldHighlights.Collection} />
          <span className={styles.lookupChainArrow} aria-hidden>
            →
          </span>
          <ChainRow
            label="Prompt"
            value={pack['Prompt ID'] || matched.promptId || '—'}
            tone={fieldHighlights['Prompt ID']}
          />
          <span className={styles.lookupChainArrow} aria-hidden>
            →
          </span>
          <ChainRow
            label="Variant preset"
            value={pack['Variant preset ID'] || matched.variantPresetId || '—'}
            tone={fieldHighlights['Variant preset ID']}
          />
          <span className={styles.lookupChainArrow} aria-hidden>
            →
          </span>
          <ChainRow
            label="Disclosure preset"
            value={pack['Disclosure preset ID'] || matched.disclosurePresetId || '—'}
            tone={fieldHighlights['Disclosure preset ID']}
          />
        </div>
        <p className={styles.lookupChainTax}>
          <strong>Shopify taxonomy:</strong>{' '}
          <span
            className={
              fieldHighlights['Shopify Category'] === 'error'
                ? styles.lookupChainBad
                : fieldHighlights['Shopify Category'] === 'warn'
                  ? styles.lookupChainWarn
                  : styles.lookupChainOk
            }
          >
            {matched.shopifyCategoryPath || pack['Shopify Category'] || '— not resolved —'}
          </span>
          {matched.taxonomySource ? ` (${matched.taxonomySource})` : ''}
        </p>
      </LookupCollapsible>

      <LookupCollapsible
        title="Inputs used for matching"
        badge={
          inputsUsed?.description
            ? inputsUsed?.title
              ? 'URL + title + description'
              : 'URL + description'
            : inputsUsed?.title
              ? 'title + URL'
              : 'URL only'
        }
        defaultOpen={Boolean(inputsUsed?.title || inputsUsed?.description)}
      >
        <p>
          <strong>Target audience:</strong>{' '}
          {pack['Target audience'] ||
            (matched.audienceGender
              ? matched.audienceGender.charAt(0).toUpperCase() + matched.audienceGender.slice(1)
              : '—')}
          {matched.audienceSource === 'url' && matched.detectedFromUrl
            ? ' (from URL)'
            : matched.audienceSource === 'manual'
              ? ' (you selected)'
              : matched.audienceSource === 'page'
                ? ' (from page peek)'
                : ''}
        </p>
        {pack['Product URL'] && (
          <p className={styles.lookupMono}>
            <strong>URL:</strong>{' '}
            {highlightKeywordsInText(pack['Product URL'], urlKeywords)}
            {matched.ruleKeywordInTitle && !inputsUsed?.title
              ? ' — paste title for title-only rules'
              : ''}
          </p>
        )}
        {inputsUsed?.title && (
          <p className={styles.lookupMono}>
            <strong>Title:</strong>{' '}
            {highlightKeywordsInText(inputsUsed.title, [
              ...urlKeywords,
              matched.ruleKeywordInTitle || '',
              matched.productTypeRule?.keyword || '',
            ])}
            {inputsUsed.titleFromPeek ? ' (peek)' : ''}
            {matched.ruleKeywordInTitle ? ` — matched “${matched.ruleKeywordInTitle}”` : ''}
          </p>
        )}
        {inputsUsed?.description && (
          <>
            <p className={styles.lookupMono}>
              <strong>Description:</strong>{' '}
              {inputsUsed.descriptionCharCount ?? inputsUsed.description.length} chars
              {inputsUsed.descriptionFromPeek ? ' (peek)' : ''}
              {inputsUsed.peekDescriptionCap
                ? ` — cap ${inputsUsed.peekDescriptionCap}; paste more to extend`
                : ''}
            </p>
            <p className={`${styles.lookupPreWrap} ${styles.lookupDescFull}`}>{inputsUsed.description}</p>
          </>
        )}
      </LookupCollapsible>

      {LOOKUP_PREVIEW_SECTIONS.map((section, index) => (
        <LookupCollapsible
          key={section.id}
          title={section.label}
          defaultOpen={index < 2}
          badge={
            section.keys.some((k) => !(pack[k] || '').trim()) ? 'has empty fields' : undefined
          }
          tone={section.keys.some((k) => missingCriticalKeys.includes(k)) ? 'warn' : 'default'}
        >
          <SectionFields
            pack={pack}
            matched={matched}
            sectionKeys={section.keys}
            fieldHighlights={fieldHighlights}
          />
        </LookupCollapsible>
      ))}

      <LookupCollapsible title="Rules that matched (debug)" defaultOpen={hasProblems}>
        <ul className={styles.lookupMatchList}>
          <li>
            Vendor:{' '}
            {matched.vendor?.vendor
              ? `${matched.vendor.vendor} (${matched.vendor.domain})`
              : 'none — add domain row in KMS'}
          </li>
          <li>
            Product type:{' '}
            {matched.productTypeRule?.keyword
              ? `“${matched.productTypeRule.keyword}” (priority ${matched.productTypeRule.priority ?? '?'}) → ${matched.productTypeRule.product_type}`
              : matched.usedUrlCategoryHint
                ? 'URL hint'
                : 'none'}
          </li>
          <li>
            Collection map:{' '}
            {matched.collectionRule?.keyword
              ? `“${matched.collectionRule.keyword}” → ${matched.collectionRule.collection_handle}`
              : 'from product-type row'}
          </li>
          {matched.taxonomyIndexScore != null && <li>Taxonomy index score: {matched.taxonomyIndexScore}</li>}
        </ul>
        {(matched.searchText || matched.taxonomySearchText) && (
          <>
            <details className={styles.lookupDetails}>
              <summary>Rule search (URL + title + description)</summary>
              <p className={styles.lookupPreWrap}>{matched.searchText}</p>
            </details>
            {matched.taxonomySearchText && matched.taxonomySearchText !== matched.searchText && (
              <details className={styles.lookupDetails}>
                <summary>Taxonomy search (URL + title only)</summary>
                <p className={styles.lookupPreWrap}>{matched.taxonomySearchText}</p>
              </details>
            )}
          </>
        )}
      </LookupCollapsible>
    </div>
  );
}