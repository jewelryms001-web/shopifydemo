'use client';

import { Link2, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ProductRecord } from '@/lib/product-types';
import { PIPELINE_STEPS } from '@/lib/demo-payload';
import { pipelineIcon } from '@/lib/pipeline-icons';
import { ShopifyPreviewCard } from './ShopifyPreviewCard';
import styles from './portal.module.css';

const DEFAULT_URL =
  'https://shop.mango.com/us/en/p/men/shirts/linen/regular-fit-100-linen-shirt/37031400/51/00';

const STEP_MS = 650;

type SheetPreview = {
  scrapeStatus?: string;
  qaStatus?: string;
  title?: string;
  productImageUrl?: string;
  generatedImageUrl?: string;
  shopifyProductUrl?: string;
  vendor?: string;
};

/** Drive the step rail from Google Sheet columns (n8n writes these as it runs). */
function applySheetProgress(hint: SheetPreview | null | undefined, queueStarted: boolean) {
  const done = new Set<string>();
  if (queueStarted) done.add('queue');

  const scrape = String(hint?.scrapeStatus || '').trim();
  const title = String(hint?.title || '').trim();
  const qa = String(hint?.qaStatus || '').trim();
  const hasImage = Boolean(
    String(hint?.productImageUrl || '').trim() ||
      String(hint?.generatedImageUrl || '').trim(),
  );
  const shopify = String(hint?.shopifyProductUrl || '').trim();

  if (scrape) done.add('scrape');
  if (hasImage) done.add('vision');
  if (title) done.add('copy');
  if (qa) done.add('qa');
  if (shopify.startsWith('http')) done.add('shopify');

  let active = 0;
  for (let i = 0; i < PIPELINE_STEPS.length; i++) {
    if (!done.has(PIPELINE_STEPS[i].id)) {
      active = i;
      break;
    }
    if (i === PIPELINE_STEPS.length - 1) active = -1;
  }

  return { done, active };
}

type FieldGroup = {
  title: string;
  fields: { key: keyof ProductRecord; label: string; multiline?: boolean }[];
};

const FIELD_GROUPS: FieldGroup[] = [
  {
    title: 'Source',
    fields: [
      { key: 'productUrl', label: 'Product URL' },
      { key: 'vendor', label: 'Vendor' },
      { key: 'productCategory', label: 'Product category' },
      { key: 'sourceTitle', label: 'Source title' },
      { key: 'sourceDescription', label: 'Source description', multiline: true },
      { key: 'scrapeStatus', label: 'Scrape status' },
      { key: 'scrapeMethod', label: 'Scrape method' },
    ],
  },
  {
    title: 'Variants',
    fields: [
      { key: 'variantProfile', label: 'Variant profile' },
      { key: 'variantPresetId', label: 'Variant preset ID' },
      { key: 'option1Name', label: 'Option 1 name' },
      { key: 'option1Values', label: 'Option 1 values' },
      { key: 'option2Name', label: 'Option 2 name' },
      { key: 'option2Values', label: 'Option 2 values' },
      { key: 'sizes', label: 'Sizes' },
      { key: 'colors', label: 'Colors' },
      { key: 'price', label: 'Price' },
      { key: 'sku', label: 'SKU' },
      { key: 'inventoryQuantity', label: 'Inventory qty' },
    ],
  },
  {
    title: 'Listing copy',
    fields: [
      { key: 'title', label: 'Title' },
      { key: 'description', label: 'Description (HTML)', multiline: true },
      { key: 'collection', label: 'Collection' },
      { key: 'tags', label: 'Tags' },
      { key: 'status', label: 'Status' },
    ],
  },
  {
    title: 'SEO & media',
    fields: [
      { key: 'seoTitle', label: 'SEO title' },
      { key: 'seoDescription', label: 'SEO description', multiline: true },
      { key: 'imageAlt', label: 'Image alt text' },
      { key: 'productImageUrl', label: 'Scraped image URL' },
      { key: 'generatedImageUrl', label: 'Generated image URL' },
      { key: 'shopifyImageUrl', label: 'Shopify CDN image' },
      { key: 'urlHandle', label: 'URL handle' },
    ],
  },
  {
    title: 'QA & Shopify',
    fields: [
      { key: 'qaStatus', label: 'QA status' },
      { key: 'aiScore', label: 'AI score' },
      { key: 'overlapPercent', label: 'Overlap %' },
      { key: 'qaIssues', label: 'QA notes', multiline: true },
      { key: 'taxonomyCategoryGid', label: 'Taxonomy GID' },
      { key: 'shopifyProductUrl', label: 'Shopify product URL' },
    ],
  },
];

function formatValue(product: ProductRecord, key: keyof ProductRecord) {
  const v = product[key];
  if (v === null || v === undefined || v === '') return '—';
  return String(v);
}

export function ProductTab() {
  const [url, setUrl] = useState(DEFAULT_URL);
  const [product, setProduct] = useState<ProductRecord | null>(null);
  const [running, setRunning] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [doneSteps, setDoneSteps] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'n8n' | 'demo' | 'loading'>('loading');
  const [statusHint, setStatusHint] = useState<string | null>(null);
  const [n8nExecUrl, setN8nExecUrl] = useState<string | null>(null);

  const loadLatest = useCallback(async () => {
    const res = await fetch('/api/product/latest');
    const data = await res.json();
    if (data.product) {
      setProduct(data.product);
      setUrl(data.product.productUrl || DEFAULT_URL);
    }
  }, []);

  useEffect(() => {
    loadLatest();
  }, [loadLatest]);

  useEffect(() => {
    fetch('/api/integration/mode')
      .then((r) => r.json())
      .then((d) => setMode(d.mode === 'n8n' ? 'n8n' : 'demo'))
      .catch(() => setMode('demo'));
  }, []);

  async function pollJob(jobId: string, n8nExecutionsUrl?: string) {
    const maxAttempts = 120;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const res = await fetch(`/api/jobs/${jobId}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Job poll failed');
      }
      if (data.status === 'complete' && data.product) {
        setDoneSteps(new Set(PIPELINE_STEPS.map((s) => s.id)));
        setActiveStep(-1);
        return data.product as ProductRecord;
      }
      if (data.partialProduct) {
        setProduct(data.partialProduct as ProductRecord);
      }
      if (data.status === 'failed') {
        throw new Error(data.error || 'Workflow failed');
      }
      const hint = data.sheetPreview as SheetPreview | null;
      const progress = applySheetProgress(hint, true);
      setDoneSteps(progress.done);
      setActiveStep(progress.active);

      if (data.waitingHint && !hint?.scrapeStatus && !hint?.title) {
        setStatusHint(
          n8nExecutionsUrl
            ? `${data.waitingHint} → ${n8nExecutionsUrl}`
            : String(data.waitingHint),
        );
      } else if (data.sheetHint && data.sheetRowFound === false) {
        setStatusHint(data.sheetHint);
      } else if (hint?.shopifyProductUrl?.startsWith('http')) {
        setStatusHint('Shopify product created — finishing…');
      } else if (hint?.title) {
        setStatusHint(`Sheet: ${hint.title.slice(0, 48)}…`);
      } else if (hint?.scrapeStatus) {
        setStatusHint(`Sheet scrape: ${hint.scrapeStatus}`);
      } else if (hint?.vendor) {
        setStatusHint(`Sheet row found (${hint.vendor}) — waiting for scrape…`);
      } else if (attempt === 0) {
        setStatusHint('n8n triggered — check Executions; sheet updates every few seconds…');
      } else {
        setStatusHint('Waiting for Google Sheet (n8n may still be running)…');
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    throw new Error('Timed out waiting for sheet (try again or check n8n execution)');
  }

  async function runDemoAnimation() {
    for (let i = 0; i < PIPELINE_STEPS.length; i++) {
      setActiveStep(i);
      await new Promise((r) => setTimeout(r, STEP_MS));
      setDoneSteps((prev) => new Set(prev).add(PIPELINE_STEPS[i].id));
    }
    setActiveStep(-1);
  }

  async function runPipeline() {
    if (running) return;
    setError(null);
    setRunning(true);
    setDoneSteps(new Set());
    setActiveStep(0);
    setProduct(null);
    setStatusHint(null);
    setN8nExecUrl(null);

    try {
      const res = await fetch('/api/jobs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Request failed');
        setRunning(false);
        return;
      }
      if (data.mode === 'demo' && data.product) {
        await runDemoAnimation();
        setProduct(data.product);
        setRunning(false);
        return;
      }
      if (data.jobId) {
        setDoneSteps(new Set(['queue']));
        setActiveStep(1);
        const when = data.webhookSentAt
          ? new Date(data.webhookSentAt).toLocaleTimeString()
          : 'just now';
        const execUrl = data.n8nExecutionsUrl as string | undefined;
        setStatusHint(
          execUrl
            ? `n8n webhook sent at ${when} — open Executions (portal polls sheet every 3s; no live n8n in UI)`
            : `n8n webhook sent at ${when} — check n8n Executions; portal polls sheet every 3s`,
        );
        if (execUrl) setN8nExecUrl(execUrl);
        const product = await pollJob(data.jobId, execUrl);
        setProduct(product);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Network error — try again');
    }
    setRunning(false);
    setStatusHint(null);
  }

  return (
    <div className={styles.productLayout}>
      <div className={styles.productMain}>
        <section className={styles.urlPanel}>
          <label className={styles.urlLabel} htmlFor="product-url">
            Competitor product URL
          </label>
          <div className={styles.urlRow}>
            <span className={styles.urlIcon} aria-hidden>
              <Link2 size={16} />
            </span>
            <input
              id="product-url"
              className={styles.urlInput}
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://shop.mango.com/…"
              disabled={running}
            />
          </div>
          <div className={styles.demoTop}>
            <button type="button" className={styles.runBtn} onClick={runPipeline} disabled={running}>
              {running ? (
                <span className={styles.runBtnInner}>
                  <span className={styles.spinner} aria-hidden />
                  Processing…
                </span>
              ) : (
                <span className={styles.runBtnInner}>
                  <Play size={16} fill="currentColor" aria-hidden />
                  Run pipeline
                </span>
              )}
            </button>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={loadLatest}
              disabled={running}
              title="Reload last saved product"
            >
              <RotateCcw size={15} aria-hidden />
            </button>
          </div>
          {mode === 'n8n' && (
            <p className={styles.modeBanner}>
              Live: portal → sheet + n8n webhook → poll sheet (steps follow sheet columns)
            </p>
          )}
          {mode === 'demo' && (
            <p className={styles.modeBannerMuted}>Demo mode (set env vars on Vercel for live n8n)</p>
          )}
          {statusHint && running && <p className={styles.statusHint}>{statusHint}</p>}
          {n8nExecUrl && running && (
            <p className={styles.statusHint}>
              <a href={n8nExecUrl} target="_blank" rel="noreferrer">
                Open n8n Executions (real-time)
              </a>
            </p>
          )}
          {error && <p className={styles.errorBanner}>{error}</p>}

          <ol className={styles.stepRailCompact} aria-label="Pipeline progress">
            {PIPELINE_STEPS.map((step, i) => {
              const Icon = pipelineIcon(step.icon);
              const isActive = activeStep === i;
              const isDone = doneSteps.has(step.id) || (!running && product != null);
              return (
                <li
                  key={step.id}
                  className={[
                    styles.stepChip,
                    isActive ? styles.stepChipActive : '',
                    isDone ? styles.stepChipDone : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <Icon size={14} aria-hidden />
                  {step.label}
                </li>
              );
            })}
          </ol>
        </section>

        {product && (
          <section className={styles.fieldStack} aria-label="Product fields">
            {FIELD_GROUPS.map((group) => (
              <details key={group.title} className={styles.fieldGroup} open={group.title === 'Listing copy'}>
                <summary className={styles.fieldGroupTitle}>{group.title}</summary>
                <dl className={styles.fieldGrid}>
                  {group.fields.map(({ key, label, multiline }) => (
                    <div key={key} className={multiline ? styles.fieldRowWide : styles.fieldRow}>
                      <dt>{label}</dt>
                      <dd>{formatValue(product, key)}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
          </section>
        )}
      </div>

      <aside className={styles.productAside}>
        <p className={styles.previewLabel}>Shopify admin preview</p>
        <ShopifyPreviewCard product={product} live={!running && product != null} />
      </aside>
    </div>
  );
}
