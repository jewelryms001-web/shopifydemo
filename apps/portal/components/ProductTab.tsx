'use client';

import { Copy, Link2, Play, RefreshCw, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProductRecord } from '@/lib/product-types';
import { readJsonResponse } from '@/lib/fetch-json';
import { PIPELINE_STEPS } from '@/lib/demo-payload';
import {
  buildRunTimingSummary,
  formatElapsedMs,
  imagePipelineComplete,
  previewViewIndexFromSheet,
  progressPercentFromDoneSteps,
  shortenRunStatusHint,
  slowRunNudge,
  stageMessageFromSheet,
  isSheetPreviewScrapeBlocked,
  runStagePhaseKey,
  stageSublineFromSheet,
  TYPICAL_RUN_HINT,
  type RunTimingSummary,
  type SheetProgressHint,
} from '@/lib/run-progress-ui';
import { pipelineIcon } from '@/lib/pipeline-icons';
import {
  clearActiveJob,
  clearAllRunWatchState,
  clearRunSnapshot,
  engineTabIsBusy,
  markWatchedJobOutcome,
  readActiveJob,
  readAudiencePreference,
  readResumeJob,
  readRunSnapshot,
  readWatchedJob,
  rememberAudienceFromResolvedGender,
  writeAudiencePreference,
  writeRunSnapshot,
  writeWatchedJob,
} from '@/lib/portal-session';
import type { AudienceChoice, AudienceGender } from '@/lib/audience-gender';
import { parseAudienceGender } from '@/lib/audience-gender';
import { portalTabHref } from '@/lib/portal-nav';
import { PORTAL_RUN_STARTED_EVENT } from './RunWatchBanner';
import { AudiencePicker, audienceGenderForApi, type PeekSuggestion } from './AudiencePicker';
import { LookupPreviewResult } from './LookupPreviewResult';
import { RunResultTiming } from './RunResultTiming';
import { ShopifyPreviewCard } from './ShopifyPreviewCard';
import styles from './portal.module.css';

const STEP_MS = 650;
const POLL_MS = 3000;

function isTransientPollError(message: string) {
  return (
    /\b502\b/.test(message) ||
    /\b503\b/.test(message) ||
    /empty body/i.test(message) ||
    /empty response/i.test(message)
  );
}

async function pollJobOnce(jobId: string) {
  const res = await fetch(`/api/jobs/${jobId}`);
  const data = await readJsonResponse<Record<string, unknown>>(res);
  return { res, data };
}

async function recoverPollViaReconcile(productUrl: string, jobId: string) {
  const recRes = await fetch('/api/jobs/reconcile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: productUrl }),
  });
  const rec = await readJsonResponse<Record<string, unknown>>(recRes);
  if (rec.reconciled && rec.product && (rec.status === 'complete' || rec.alreadyComplete)) {
    return {
      status: 'complete' as const,
      product: rec.product as ProductRecord,
      jobId: String(rec.jobId || jobId),
      recovered: true,
    };
  }
  if (rec.reconciled && rec.status === 'failed' && rec.product) {
    return {
      status: 'failed' as const,
      product: rec.product as ProductRecord,
      error: String(rec.error || 'QA failed'),
      jobId: String(rec.jobId || jobId),
      recovered: true,
    };
  }
  return null;
}

async function fetchJobPollWithRetry(jobId: string, productUrl: string) {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const { res, data } = await pollJobOnce(jobId);
      if (!res.ok) {
        throw new Error(String(data.error || 'Job poll failed'));
      }
      return data;
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      if (isTransientPollError(lastError.message) && attempt < 3) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        continue;
      }
      if (isTransientPollError(lastError.message) && productUrl.startsWith('http')) {
        try {
          const recovered = await recoverPollViaReconcile(productUrl, jobId);
          if (recovered?.status === 'complete') {
            return {
              status: 'complete',
              product: recovered.product,
              jobId: recovered.jobId,
              pollRecovered: true,
            };
          }
          if (recovered?.status === 'failed') {
            return {
              status: 'failed',
              qaFailed: true,
              error: recovered.error,
              product: recovered.product,
              jobId: recovered.jobId,
              pollRecovered: true,
            };
          }
        } catch {
          /* fall through */
        }
      }
      throw lastError;
    }
  }
  throw lastError ?? new Error('Job poll failed');
}

type SheetPreview = SheetProgressHint;

function applySheetProgress(hint: SheetPreview | null | undefined, queueStarted: boolean) {
  const done = new Set<string>();
  if (queueStarted) done.add('queue');

  const scrape = String(hint?.scrapeStatus || '').trim();
  const title = String(hint?.title || '').trim();
  const qa = String(hint?.qaStatus || '').trim();
  const qaUpper = qa.toUpperCase();
  const hasImage = Boolean(
    String(hint?.productImageUrl || '').trim() ||
      String(hint?.generatedImageUrl || '').trim() ||
      String(hint?.generatedFrontUrl || '').trim(),
  );
  const shopify = String(hint?.shopifyProductUrl || '').trim();

  if (scrape) done.add('scrape');
  if (hasImage) done.add('vision');
  if (title) done.add('copy');
  if (qa && (qaUpper === 'PASS' || qaUpper.startsWith('FAIL'))) done.add('qa');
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
      { key: 'forceBrowser', label: 'Force browser' },
      { key: 'vendor', label: 'Vendor' },
      { key: 'productCategory', label: 'Product category' },
      { key: 'sourceTitle', label: 'Source title' },
      { key: 'sourceDescription', label: 'Source description', multiline: true },
      { key: 'scrapeStatus', label: 'Scrape status' },
      { key: 'scrapeMethod', label: 'Scrape method' },
    ],
  },
  {
    title: 'Variants (portal preset vs scrape)',
    fields: [
      { key: 'variantBuildSource', label: 'Variant build source' },
      { key: 'variantBuildCount', label: 'Variant build count' },
      { key: 'variantProfile', label: 'Variant profile' },
      { key: 'variantPresetId', label: 'Variant preset ID' },
      { key: 'option1Name', label: 'Portal — Option 1 name' },
      { key: 'option1Values', label: 'Portal — Option 1 values' },
      { key: 'option2Name', label: 'Portal — Option 2 name' },
      { key: 'option2Values', label: 'Portal — Option 2 values' },
      { key: 'sizes', label: 'Scrape — Sizes' },
      { key: 'colors', label: 'Scrape — Colors' },
      { key: 'scrapedVariants', label: 'Scrape — matrix JSON', multiline: true },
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
      { key: 'taxonomyCategoryName', label: 'Shopify taxonomy name' },
      { key: 'taxonomyCategoryPath', label: 'Shopify taxonomy path' },
      { key: 'taxonomyCategoryGid', label: 'Shopify taxonomy GID' },
      { key: 'shopifyProductUrl', label: 'Shopify product URL' },
    ],
  },
];

function formatValue(product: ProductRecord, key: keyof ProductRecord) {
  const v = product[key];
  if (v === null || v === undefined || v === '') return '—';
  if (key === 'forceBrowser') return v ? 'Yes' : 'No (auto)';
  return String(v);
}

function confirmRefreshSheet(hasProduct: boolean) {
  if (!hasProduct) return true;
  return window.confirm(
    'Load latest row from Google Sheet?\n\nThis replaces the fields and preview below with the live sheet row for this URL. Your last finished Run stays saved — use “Restore last run” to bring it back.',
  );
}

function confirmClearUrl(hasProduct: boolean, running: boolean, hasUrl: boolean) {
  if (running) {
    window.alert('Wait for the pipeline to finish before clearing the URL.');
    return false;
  }
  if (!hasUrl) return true;
  if (hasProduct) {
    return window.confirm(
      'Clear the competitor URL?\n\nField data below stays until you sync the row or start a new Run.',
    );
  }
  return true;
}

export function ProductTab() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [url, setUrl] = useState('');
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const [product, setProduct] = useState<ProductRecord | null>(null);
  const [running, setRunning] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [doneSteps, setDoneSteps] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'n8n' | 'demo' | 'loading'>('loading');
  const [statusHint, setStatusHint] = useState<string | null>(null);
  const [productPane, setProductPane] = useState<'run' | 'result'>('run');
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [lastRunTiming, setLastRunTiming] = useState<RunTimingSummary | null>(null);
  const [runSheetHint, setRunSheetHint] = useState<SheetProgressHint | null>(null);
  const [timeInPhaseMs, setTimeInPhaseMs] = useState(0);
  const [timeInImagePipelineMs, setTimeInImagePipelineMs] = useState(0);
  const runPhaseRef = useRef({ key: '', startedAt: 0 });
  const imagePipelineStartedAtRef = useRef(0);
  const runStartedAtRef = useRef<number | null>(null);
  const [previewRefreshKey, setPreviewRefreshKey] = useState(0);
  const [hasSavedRun, setHasSavedRun] = useState(false);
  const [sheetRefreshing, setSheetRefreshing] = useState(false);
  const [qaUser, setQaUser] = useState<{ displayName: string } | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [audienceChoice, setAudienceChoice] = useState<AudienceChoice>('auto');
  const [lookupPreview, setLookupPreview] = useState<{
    starterPack: Record<string, string>;
    sheetWritePreview?: Record<string, string>;
    matched: Record<string, unknown>;
    missingKeys?: string[];
    missingCriticalKeys?: string[];
    inputsUsed?: {
      title?: string;
      description?: string;
      titleFromPeek?: boolean;
      descriptionFromPeek?: boolean;
    };
  } | null>(null);
  const [lookupPreviewLoading, setLookupPreviewLoading] = useState(false);
  const [competitorTitle, setCompetitorTitle] = useState('');
  const [competitorDescription, setCompetitorDescription] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [variantQty, setVariantQty] = useState('5');
  /** Last portal peek for the current URL (page title + audience guess), from Check lookups or Run. */
  const [peekSuggestion, setPeekSuggestion] = useState<PeekSuggestion | null>(null);
  const peekUrlRef = useRef<string>('');
  const runningRef = useRef(false);
  const pollCancelledRef = useRef(false);
  const currentPollingJobIdRef = useRef<string | null>(null);

  function lookupHintPayload() {
    return {
      competitorTitle: competitorTitle.trim() || undefined,
      competitorDescription: competitorDescription.trim() || undefined,
    };
  }

  /** Keep the page suggestion only while it belongs to the URL it was fetched for. */
  function rememberPeek(forUrl: string, peek: unknown) {
    if (!peek || typeof peek !== 'object') return;
    peekUrlRef.current = forUrl;
    setPeekSuggestion(peek as PeekSuggestion);
  }

  function applyAudiencePrefForUrl(target: string) {
    const pref = readAudiencePreference(target);
    setAudienceChoice(pref ?? 'auto');
  }

  function rememberAudienceAfterRun(
    target: string,
    choice: AudienceChoice,
    resolvedGender: unknown,
  ) {
    const gender = parseAudienceGender(resolvedGender);
    if (gender && (choice === 'auto' || choice === 'unisex')) {
      rememberAudienceFromResolvedGender(target, gender);
      setAudienceChoice(gender);
      return;
    }
    if (choice !== 'auto') writeAudiencePreference(target, choice);
  }

  function onUrlInput(next: string) {
    setUrl(next);
    if (peekUrlRef.current && next.trim() !== peekUrlRef.current) {
      setPeekSuggestion(null);
      peekUrlRef.current = '';
    }
    const trimmed = next.trim();
    if (trimmed.startsWith('http')) applyAudiencePrefForUrl(trimmed);
  }

  /** Quality Re-run queue — prefill URL; clear stale tab when engine slot is free (no confirm). */
  useEffect(() => {
    const fromQuery = searchParams.get('url')?.trim();
    if (!fromQuery?.startsWith('http')) return;

    const fromQuality = searchParams.get('rerun') === '1';
    const busy = runningRef.current || engineTabIsBusy();
    const active = readResumeJob();

    if (fromQuality) {
      if (busy && active?.url && active.url.trim().toLowerCase() !== fromQuery.toLowerCase()) {
        setStatusHint(
          'A run is still active for another URL. Stop waiting or let it finish — then use Re-run again.',
        );
        return;
      }
      if (busy) {
        setUrl(fromQuery);
        setProductPane('run');
        setStatusHint('Run in progress for this URL — tab left as-is until it finishes.');
        router.replace(portalTabHref('product', { url: fromQuery }), { scroll: false });
        return;
      }
      clearBrowserTabRunCache(fromQuery);
      setProductPane('run');
      setStatusHint(
        'Tab cleared for Quality re-run (browser only). Postgres History unchanged — Run when ready.',
      );
      router.replace(portalTabHref('product', { url: fromQuery }), { scroll: false });
      return;
    }

    if (runningRef.current || busy) return;
    setUrl(fromQuery);
    setProductPane('run');
    applyAudiencePrefForUrl(fromQuery);
    setPeekSuggestion(null);
    peekUrlRef.current = '';
    setLookupPreview(null);
    setError(null);
    setStatusHint(null);
  }, [searchParams, router]);

  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  useEffect(() => {
    runStartedAtRef.current = runStartedAt;
  }, [runStartedAt]);

  function rememberRunTiming(): RunTimingSummary | null {
    const timing = buildRunTimingSummary(runStartedAtRef.current, 0);
    if (timing) setLastRunTiming(timing);
    return timing;
  }

  useEffect(() => {
    if (!running || runStartedAt == null) return;
    const tick = () => {
      const phaseKey = runStagePhaseKey(runSheetHint);
      if (phaseKey !== runPhaseRef.current.key) {
        runPhaseRef.current = { key: phaseKey, startedAt: Date.now() };
      }
      const inImagePipeline =
        runSheetHint &&
        !imagePipelineComplete(runSheetHint) &&
        !isSheetPreviewScrapeBlocked(runSheetHint) &&
        Boolean(
          String(runSheetHint.productImageUrl || '').trim() ||
            String(runSheetHint.generatedFrontUrl || '').trim() ||
            String(runSheetHint.generatedImageUrl || '').trim(),
        );
      if (inImagePipeline) {
        if (!imagePipelineStartedAtRef.current) {
          imagePipelineStartedAtRef.current = Date.now();
        }
        setTimeInImagePipelineMs(Math.max(0, Date.now() - imagePipelineStartedAtRef.current));
      } else {
        imagePipelineStartedAtRef.current = 0;
        setTimeInImagePipelineMs(0);
      }
      setElapsedMs(Date.now() - runStartedAt);
      setTimeInPhaseMs(Math.max(0, Date.now() - runPhaseRef.current.startedAt));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [running, runStartedAt, runSheetHint]);

  useEffect(() => {
    if (product && !running) setProductPane('result');
  }, [product, running]);

  /** Old runs: timing was not in sessionStorage — load from Postgres History when signed in. */
  useEffect(() => {
    if (mode !== 'n8n' || !product || running || lastRunTiming) return;
    if (authChecked && !qaUser) return;
    const target = (product.productUrl || url).trim();
    if (!target.startsWith('http')) return;

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/runs/history?limit=40&url=${encodeURIComponent(target)}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        type HistRow = {
          productUrl: string;
          durationMs?: number | null;
          finishedAt?: string | null;
        };
        const runs = (data.runs || []) as HistRow[];
        const match = runs.find(
          (r) => r.productUrl.trim().toLowerCase() === target.toLowerCase(),
        );
        if (
          !cancelled &&
          match?.durationMs != null &&
          match.durationMs > 0 &&
          match.finishedAt
        ) {
          setLastRunTiming({
            durationMs: match.durationMs,
            finishedAt: match.finishedAt,
          });
        }
      } catch {
        /* History timing is optional */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mode, product, url, running, lastRunTiming, authChecked, qaUser]);

  useEffect(() => {
    const snap = readRunSnapshot();
    if (snap?.product) {
      setProduct(snap.product);
      if (snap.url) setUrl(snap.url);
      setHasSavedRun(true);
      setDoneSteps(new Set(PIPELINE_STEPS.map((s) => s.id)));
      setActiveStep(-1);
      if (snap.durationMs != null && snap.finishedAt) {
        setLastRunTiming({ durationMs: snap.durationMs, finishedAt: snap.finishedAt });
      }
    }
  }, []);

  useEffect(() => {
    fetch('/api/integration/mode')
      .then((r) => r.json())
      .then((d) => setMode(d.mode === 'n8n' ? 'n8n' : 'demo'))
      .catch(() => setMode('demo'));
  }, []);

  useEffect(() => {
    if (mode !== 'n8n') {
      setAuthChecked(true);
      return;
    }
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => {
        setQaUser(d.user ? { displayName: d.user.displayName } : null);
        setAuthChecked(true);
      })
      .catch(() => setAuthChecked(true));
  }, [mode]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (runningRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const applyPollPayload = useCallback((data: Record<string, unknown>, attempt = 0) => {
    const hint = data.sheetPreview as SheetPreview | null;
    const fromSheet = (data.sheetProduct || data.partialProduct) as ProductRecord | undefined;
    if (fromSheet) setProduct(fromSheet);

    const progress = applySheetProgress(hint, true);
    setDoneSteps(progress.done);
    setActiveStep(progress.active);

    setRunSheetHint(hint ?? null);
    if (
      isSheetPreviewScrapeBlocked(hint) ||
      data.qaFailedForJob ||
      data.sheetOutcome === 'qa_failed'
    ) {
      setStatusHint(
        isSheetPreviewScrapeBlocked(hint)
          ? 'No product image — stopping run…'
          : 'Quality check failed — finishing run…',
      );
    } else if (data.staleCompleteHint && !data.completeForJob) {
      setStatusHint(shortenRunStatusHint(String(data.staleCompleteHint)));
    } else if (data.sheetHint && data.sheetRowFound === false) {
      setStatusHint(shortenRunStatusHint(String(data.sheetHint)));
    } else if (data.waitingHint && !hint?.scrapeStatus && !hint?.title) {
      setStatusHint(shortenRunStatusHint(String(data.waitingHint)));
    } else if (data.waitingForShopify && data.waitingHint) {
      setStatusHint(shortenRunStatusHint(String(data.waitingHint)));
    } else if (attempt === 0) {
      setStatusHint('Engine started — syncing with the sheet.');
    } else {
      setStatusHint(null);
    }
  }, []);

  const stopRunWaiting = useCallback(async () => {
    pollCancelledRef.current = true;
    const jobId = currentPollingJobIdRef.current || readActiveJob()?.jobId;
    if (jobId) {
      try {
        const cancelRes = await fetch(`/api/jobs/${jobId}/cancel`, { method: 'POST' });
        if (cancelRes.headers.get('content-type')?.includes('json')) {
          await readJsonResponse(cancelRes);
        }
      } catch {
        /* portal cancel is best-effort */
      }
    }
    clearActiveJob();
    currentPollingJobIdRef.current = null;
    setRunning(false);
    setRunStartedAt(null);
    setElapsedMs(0);
    setActiveStep(-1);
    setRunSheetHint(null);
    setTimeInPhaseMs(0);
    runPhaseRef.current = { key: '', startedAt: 0 };
    setStatusHint(
      'Stopped waiting in this tab — the engine may still be running. Check History when the run finishes.',
    );
  }, []);

  const finishWatch = useCallback((jobId: string, targetUrl: string, outcome: 'complete' | 'failed') => {
    const startedAt = readWatchedJob()?.startedAt || new Date().toISOString();
    markWatchedJobOutcome({ jobId, url: targetUrl, startedAt }, outcome);
    clearActiveJob();
  }, []);

  function clearBrowserTabRunCache(keepUrl?: string) {
    clearRunSnapshot();
    if (!engineTabIsBusy() && !runningRef.current) {
      clearAllRunWatchState();
    }
    pollCancelledRef.current = false;
    currentPollingJobIdRef.current = null;
    setHasSavedRun(false);
    setUrl(keepUrl ?? '');
    setCompetitorTitle('');
    setCompetitorDescription('');
    setLookupPreview(null);
    setPeekSuggestion(null);
    peekUrlRef.current = '';
    setProduct(null);
    setDoneSteps(new Set());
    setActiveStep(-1);
    setError(null);
    setLastRunTiming(null);
    setPreviewRefreshKey((k) => k + 1);
    if (keepUrl?.trim().startsWith('http')) applyAudiencePrefForUrl(keepUrl.trim());
    else setAudienceChoice('auto');
  }

  const pollJob = useCallback(
    async (jobId: string) => {
      currentPollingJobIdRef.current = jobId;
      const maxAttempts = 240;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (pollCancelledRef.current) {
          clearActiveJob();
          return null;
        }
        const data = await fetchJobPollWithRetry(jobId, url.trim());
        if (
          data.status === 'failed' &&
          String(data.error || '').includes('Cancelled in portal')
        ) {
          clearActiveJob();
          return null;
        }
        if (data.status === 'complete' && data.product) {
          setDoneSteps(new Set(PIPELINE_STEPS.map((s) => s.id)));
          setActiveStep(-1);
          const p = data.product as ProductRecord;
          const timing = rememberRunTiming();
          writeRunSnapshot({
            jobId,
            url,
            product: p,
            savedAt: new Date().toISOString(),
            ...(timing
              ? { durationMs: timing.durationMs, finishedAt: timing.finishedAt }
              : {}),
          });
          setHasSavedRun(true);
          finishWatch(jobId, url.trim(), 'complete');
          if (data.pollRecovered) {
            setStatusHint(
              'Run finished on sheet — portal synced History after a brief server timeout (no action needed).',
            );
          }
          return p;
        }
        if (data.status === 'failed') {
          finishWatch(jobId, url.trim(), 'failed');
          const failProduct = data.product as ProductRecord | undefined;
          if (failProduct) {
            setProduct(failProduct);
            setDoneSteps(
              new Set(PIPELINE_STEPS.filter((s) => s.id !== 'shopify').map((s) => s.id)),
            );
            setActiveStep(-1);
            const timing = rememberRunTiming();
            writeRunSnapshot({
              jobId,
              url,
              product: failProduct,
              savedAt: new Date().toISOString(),
              ...(timing
                ? { durationMs: timing.durationMs, finishedAt: timing.finishedAt }
                : {}),
            });
            setHasSavedRun(true);
            const qa = String(failProduct.qaStatus || '').toUpperCase();
            if (qa.startsWith('BLOCKED') || qa.startsWith('FAIL')) {
              setError(null);
              return failProduct;
            }
            throw new Error(String(data.error || 'QA failed — see sheet fields below'));
          }
          throw new Error(String(data.error || 'Workflow failed'));
        }
        applyPollPayload(data, attempt);
        if (pollCancelledRef.current) {
          clearActiveJob();
          return null;
        }
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
      clearActiveJob();
      throw new Error(
        'Still waiting for the Shopify link. Check History — if QA is PASS, you can RETRY and keep Generated Image URL on the row.',
      );
    },
    [applyPollPayload, finishWatch, url],
  );

  useEffect(() => {
    if (mode !== 'n8n') return;
    const active = readResumeJob();
    if (!active?.jobId) return;
    const ageMs = Date.now() - new Date(active.startedAt).getTime();
    if (ageMs > 15 * 60 * 1000) {
      clearAllRunWatchState();
      return;
    }
    let cancelled = false;
    pollCancelledRef.current = false;
    currentPollingJobIdRef.current = active.jobId;
    (async () => {
      setRunning(true);
      setError(null);
      setUrl(active.url);
      setRunStartedAt(new Date(active.startedAt).getTime());
      setDoneSteps(new Set(['queue']));
      setActiveStep(1);
      setProductPane('run');
      setStatusHint('Resuming — syncing with the processing engine…');
      try {
        const p = await pollJob(active.jobId);
        if (!cancelled && p) setProduct(p);
      } catch (e) {
        if (!cancelled && !pollCancelledRef.current) {
          setError(e instanceof Error ? e.message : 'Poll failed');
        }
      } finally {
        if (!cancelled) {
          setRunning(false);
          setRunStartedAt(null);
          setElapsedMs(0);
          if (!pollCancelledRef.current) setStatusHint(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, pollJob]);

  async function refreshFromSheet() {
    const target = url.trim();
    if (!target.startsWith('http')) {
      setError('Paste a valid URL before refreshing from sheet');
      return;
    }
    if (!confirmRefreshSheet(Boolean(product))) return;
    setSheetRefreshing(true);
    setError(null);
    try {
      const res = await fetch(`/api/sheet/row?url=${encodeURIComponent(target)}`);
      const data = await readJsonResponse<Record<string, unknown>>(res);
      if (!res.ok) throw new Error(String(data.error || 'Sheet refresh failed'));
      if (!data.sheetRowFound) {
        setError('No sheet row for this URL yet — Run pipeline or add the URL on Master_Sheetv1');
        return;
      }
      if (data.product) {
        setProduct(data.product as ProductRecord);
        const progress = applySheetProgress(data.sheetPreview as SheetPreview, false);
        setDoneSteps(progress.done);
        setActiveStep(progress.active);
        let hint = `Row synced at ${new Date().toLocaleTimeString()}`;
        try {
          const recRes = await fetch('/api/jobs/reconcile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: target }),
          });
          const rec = await readJsonResponse<Record<string, unknown>>(recRes);
          if (rec.reconciled && rec.product) {
            setProduct(rec.product as ProductRecord);
            writeRunSnapshot({
              jobId: String(rec.jobId || 'reconciled'),
              url: target,
              product: rec.product as ProductRecord,
              savedAt: new Date().toISOString(),
            });
            setHasSavedRun(true);
            hint =
              rec.status === 'complete'
                ? `${hint} — run synced to History (engine finished after Stop waiting).`
                : `${hint} — QA outcome saved to History.`;
          }
        } catch {
          /* reconcile optional */
        }
        setStatusHint(hint);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sheet refresh failed');
    } finally {
      setSheetRefreshing(false);
    }
  }

  function refreshShopifyPreview() {
    setPreviewRefreshKey((k) => k + 1);
    if (!product) {
      void refreshFromSheet();
    }
  }

  function restoreLastRun() {
    const snap = readRunSnapshot();
    if (!snap?.product) {
      setError('No saved Run in this browser tab — finish a Run first');
      return;
    }
    setProduct(snap.product);
    setUrl(snap.url);
    setProductPane('result');
    setDoneSteps(new Set(PIPELINE_STEPS.map((s) => s.id)));
    setActiveStep(-1);
    if (snap.durationMs != null && snap.finishedAt) {
      setLastRunTiming({ durationMs: snap.durationMs, finishedAt: snap.finishedAt });
    }
    setStatusHint(`Restored Run from ${new Date(snap.savedAt).toLocaleString()}`);
  }

  function clearCompetitorUrl() {
    if (!confirmClearUrl(Boolean(product), running, Boolean(url.trim()))) return;
    setUrl('');
    setPeekSuggestion(null);
    peekUrlRef.current = '';
    setError(null);
  }

  async function copyToClipboard(label: string, text: string) {
    const value = text.trim();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopyToast(`Copied ${label}`);
      window.setTimeout(() => setCopyToast(null), 2200);
    } catch {
      setError(`Could not copy ${label} — select and copy manually`);
    }
  }

  async function runDemoAnimation() {
    for (let i = 0; i < PIPELINE_STEPS.length; i++) {
      setActiveStep(i);
      await new Promise((r) => setTimeout(r, STEP_MS));
      setDoneSteps((prev) => new Set(prev).add(PIPELINE_STEPS[i].id));
    }
    setActiveStep(-1);
  }

  async function checkLookupsBeforeRun() {
    const target = url.trim();
    if (!target.startsWith('http')) {
      setError('Paste a valid product URL before checking lookups');
      return;
    }
    if (mode === 'n8n' && authChecked && !qaUser) {
      setError('Sign in to preview lookups.');
      return;
    }
    setLookupPreviewLoading(true);
    setError(null);
    try {
      // Genderless URL on Auto is fine: the server peeks the page and decides (or returns a guess).
      const res = await fetch('/api/lookups/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: target,
          audienceChoice,
          title: competitorTitle.trim() || undefined,
          description: competitorDescription.trim() || undefined,
        }),
      });
      const data = await readJsonResponse<Record<string, unknown>>(res);
      rememberPeek(target, data.peek);
      if (!res.ok) {
        setLookupPreview(null);
        setError(String(data.error || 'Lookup preview failed'));
        return;
      }
      setLookupPreview({
        starterPack: (data.sheetWritePreview ?? data.starterPack) as Record<string, string>,
        sheetWritePreview: data.sheetWritePreview as Record<string, string> | undefined,
        matched: data.matched as Record<string, unknown>,
        missingKeys: data.missingKeys as string[] | undefined,
        missingCriticalKeys: data.missingCriticalKeys as string[] | undefined,
        inputsUsed: data.inputsUsed as
          | {
              title?: string;
              description?: string;
              titleFromPeek?: boolean;
              descriptionFromPeek?: boolean;
            }
          | undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Lookup preview failed');
    } finally {
      setLookupPreviewLoading(false);
    }
  }

  async function runPipeline() {
    if (running) return;
    const target = url.trim();
    if (!target.startsWith('http')) {
      setError('Paste a valid product URL (https://…)');
      return;
    }
    if (mode === 'n8n' && authChecked && !qaUser) {
      setError('Sign in as a QA tester before running (Register or Sign in top-right).');
      return;
    }
    const audience = audienceGenderForApi(target, audienceChoice);
    if (
      product &&
      !window.confirm(
        'Start a new Run?\n\nThe sheet row will be set to RETRY and outputs cleared. Your previous finished Run stays in “Restore last run” until you replace it with a new completion.',
      )
    ) {
      return;
    }
    setError(null);
    pollCancelledRef.current = false;
    currentPollingJobIdRef.current = null;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(PORTAL_RUN_STARTED_EVENT));
    }
    setRunning(true);
    setDoneSteps(new Set());
    setActiveStep(0);
    setProduct(null);
    setLastRunTiming(null);
    setRunStartedAt(Date.now());
    setElapsedMs(0);
    setProductPane('run');
    setStatusHint(
      audience.ambiguous && mode === 'n8n'
        ? 'Reading the competitor page to decide Men / Women / Kids before starting the engine…'
        : null,
    );

    try {
      const res = await fetch('/api/jobs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: target,
          audienceGender: audience.audienceGender ?? undefined,
          audienceChoice:
            audience.audienceChoice !== 'auto' ? audience.audienceChoice : undefined,
          variantQty: variantQty.trim() === '' ? '5' : variantQty.trim(),
          sellPrice: sellPrice.trim() || undefined,
          forceBrowser: 'auto',
          ...lookupHintPayload(),
        }),
      });
      const data = await readJsonResponse<Record<string, unknown>>(res);
      rememberPeek(target, data.peek);
      if (!res.ok) {
        setError(String(data.error || 'Request failed'));
        setStatusHint(null);
        setActiveStep(-1);
        setRunning(false);
        return;
      }
      if (data.mode === 'demo' && data.product) {
        const demoProduct = data.product as ProductRecord;
        await runDemoAnimation();
        setProduct(demoProduct);
        const timing = rememberRunTiming();
        writeRunSnapshot({
          jobId: 'demo',
          url: target,
          product: demoProduct,
          savedAt: new Date().toISOString(),
          ...(timing ? { durationMs: timing.durationMs, finishedAt: timing.finishedAt } : {}),
        });
        setHasSavedRun(true);
        setRunning(false);
        return;
      }
      rememberAudienceAfterRun(target, audienceChoice, data.audienceGender);

      if (data.jobId) {
        writeWatchedJob({
          jobId: String(data.jobId),
          url: target,
          startedAt: new Date().toISOString(),
        });
        setDoneSteps(new Set(['queue']));
        setActiveStep(1);
        const when = data.webhookSentAt
          ? new Date(String(data.webhookSentAt)).toLocaleTimeString()
          : 'just now';
        const audienceNote =
          data.audienceSource === 'page' && data.audienceGender
            ? ` · audience ${String(data.audienceGender)} guessed from page title`
            : '';
        setStatusHint(`Engine started at ${when} — syncing with the sheet${audienceNote}`);
        const finished = await pollJob(String(data.jobId));
        if (finished) setProduct(finished);
      }
    } catch (e) {
      if (!pollCancelledRef.current) {
        setError(e instanceof Error ? e.message : 'Network error — try again');
      }
    }
    setRunning(false);
    setRunStartedAt(null);
    setElapsedMs(0);
    if (!pollCancelledRef.current) setStatusHint(null);
    currentPollingJobIdRef.current = null;
  }

  const progressPct = progressPercentFromDoneSteps(doneSteps, running);
  const runStageMain = stageMessageFromSheet(runSheetHint, timeInImagePipelineMs);
  const inImagePipeline =
    running && Boolean(runSheetHint && !imagePipelineComplete(runSheetHint));
  const runSubline = running
    ? stageSublineFromSheet(runSheetHint, elapsedMs, timeInImagePipelineMs) ||
      (inImagePipeline ? null : slowRunNudge(elapsedMs))
    : null;
  const previewViewIndex = running
    ? previewViewIndexFromSheet(runSheetHint, timeInImagePipelineMs)
    : undefined;

  return (
    <div className={styles.productLayout}>
      <div className={styles.productMain}>
        <div className={styles.productSubTabs} role="tablist" aria-label="Product sections">
          {(
            [
              ['run', 'Run'],
              ['result', product ? 'Result' : 'Result (empty)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={productPane === id}
              className={productPane === id ? styles.productSubTabActive : styles.productSubTab}
              onClick={() => setProductPane(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {running && (
          <div className={styles.runStickyBar} aria-live="polite">
            <div className={styles.runStickyTop}>
              <span className={styles.runElapsed}>{formatElapsedMs(elapsedMs)}</span>
              <p className={styles.runStageLine}>{statusHint ?? runStageMain}</p>
            </div>
            <div className={styles.progressBarTrack} aria-hidden>
              <div className={styles.progressBarFill} style={{ width: `${progressPct}%` }} />
            </div>
            {runSubline ? <p className={styles.runNudge}>{runSubline}</p> : null}
          </div>
        )}

        {productPane === 'run' && (
        <section className={styles.urlPanel}>
          {TYPICAL_RUN_HINT ? (
            <p className={styles.runExpectation}>{TYPICAL_RUN_HINT}</p>
          ) : null}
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
              onChange={(e) => onUrlInput(e.target.value)}
              placeholder="Paste competitor product URL (https://…)"
              disabled={running}
            />
            <button
              type="button"
              className={styles.urlCopyBtn}
              onClick={() => void copyToClipboard('URL', url)}
              disabled={running || !url.trim()}
              title="Copy URL"
              aria-label="Copy competitor URL"
            >
              <Copy size={16} aria-hidden />
            </button>
            <button
              type="button"
              className={styles.urlClearBtn}
              onClick={clearCompetitorUrl}
              disabled={running || !url}
              title="Clear URL"
              aria-label="Clear competitor URL"
            >
              <X size={16} aria-hidden />
            </button>
          </div>
          {mode === 'n8n' && (
            <AudiencePicker
              url={url}
              choice={audienceChoice}
              onChange={(c) => {
                setAudienceChoice(c);
                setLookupPreview(null);
                if (url.trim().startsWith('http') && c !== 'auto') {
                  writeAudiencePreference(url.trim(), c);
                }
              }}
              disabled={running}
              suggestion={peekSuggestion}
            />
          )}
          {mode === 'n8n' && (
            <div className={styles.commerceFields}>
              <label className={styles.commerceField}>
                <span>Sell price</span>
                <input
                  className={styles.lookupInput}
                  type="text"
                  inputMode="decimal"
                  placeholder="Blank = competitor price"
                  value={sellPrice}
                  onChange={(e) => setSellPrice(e.target.value)}
                  disabled={running}
                  aria-label="Sell price for every variant"
                />
              </label>
              <label className={styles.commerceField}>
                <span>Qty each variant</span>
                <input
                  className={styles.lookupInput}
                  type="number"
                  min={0}
                  max={9999}
                  step={1}
                  value={variantQty}
                  onChange={(e) => setVariantQty(e.target.value)}
                  disabled={running}
                  aria-label="Quantity on each scraped variant"
                />
              </label>
            </div>
          )}
          {mode === 'n8n' && authChecked && qaUser && (
            <details className={styles.howRunDetails}>
              <summary>Optional lookup hints</summary>
              <div className={styles.lookupHintFields}>
                <input
                  className={styles.lookupInput}
                  type="text"
                  placeholder="Competitor title (when the page is blocked)"
                  value={competitorTitle}
                  onChange={(e) => {
                    setCompetitorTitle(e.target.value);
                    setLookupPreview(null);
                  }}
                  disabled={running}
                  aria-label="Competitor product title for lookups"
                />
                <textarea
                  className={styles.lookupTextarea}
                  placeholder="Short description snippet (fabric, fit, …)"
                  value={competitorDescription}
                  onChange={(e) => {
                    setCompetitorDescription(e.target.value);
                    setLookupPreview(null);
                  }}
                  disabled={running}
                  rows={2}
                  aria-label="Competitor description snippet for lookups"
                />
              </div>
              <button
                type="button"
                className={styles.textToolBtn}
                onClick={() => void checkLookupsBeforeRun()}
                disabled={running || lookupPreviewLoading || !url.trim()}
                style={{ marginTop: '0.5rem' }}
              >
                <Search size={14} aria-hidden />
                {lookupPreviewLoading ? 'Checking lookups…' : 'Check lookups'}
              </button>
            </details>
          )}
          {lookupPreview && productPane === 'run' && (
            <LookupPreviewResult
              starterPack={lookupPreview.sheetWritePreview ?? lookupPreview.starterPack}
              matched={lookupPreview.matched as Parameters<typeof LookupPreviewResult>[0]['matched']}
              missingKeys={lookupPreview.missingKeys}
              missingCriticalKeys={lookupPreview.missingCriticalKeys}
              inputsUsed={lookupPreview.inputsUsed}
              title="Lookup preview"
            />
          )}
          <div className={styles.demoTop}>
            <button
              type="button"
              className={styles.runBtn}
              onClick={runPipeline}
              disabled={running}
            >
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
            {running && (
              <button
                type="button"
                className={[styles.ghostBtn, styles.stopSideBtn].join(' ')}
                onClick={() => void stopRunWaiting()}
                title="Stop waiting in this tab — engine may still run in the background"
              >
                <span className={styles.runBtnInner}>
                  <X size={15} aria-hidden />
                  Stop waiting
                </span>
              </button>
            )}
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={refreshFromSheet}
              disabled={running || sheetRefreshing || !url.trim()}
              title="Sync latest row from Google Sheet for this URL"
              aria-label="Sync row from Google Sheet"
            >
              <RefreshCw size={15} className={sheetRefreshing ? styles.spinIcon : ''} aria-hidden />
            </button>
          </div>
          <div className={styles.productToolRow}>
            <button
              type="button"
              className={styles.textToolBtn}
              onClick={restoreLastRun}
              disabled={running || !hasSavedRun}
              title="Restore the last browser snapshot (separate from History on Postgres)"
            >
              <RotateCcw size={14} aria-hidden />
              Restore last run
            </button>
            <button
              type="button"
              className={[styles.textToolBtn, styles.dangerToolBtn].join(' ')}
              onClick={() => {
                if (
                  !window.confirm(
                    'Clear this tab for a new Run?\n\n' +
                      '• Removes browser-only cache (URL, fields, preview, “Restore last run”).\n' +
                      '• Does NOT delete History on Render Postgres — finished runs stay in the History tab.\n' +
                      '• Does not change the Google Sheet row.',
                  )
                ) {
                  return;
                }
                if (engineTabIsBusy() || running) {
                  window.alert(
                    'Cannot clear tab while a run is active. Use Stop waiting or wait until the engine finishes.',
                  );
                  return;
                }
                clearBrowserTabRunCache();
                setProductPane('run');
                setStatusHint(
                  'Tab cleared for a new Run. History on Postgres is unchanged — open History tab to view past runs.',
                );
              }}
              disabled={running || (!hasSavedRun && !product)}
              title="Clear browser tab cache only (History on Postgres is kept)"
            >
              <Trash2 size={14} aria-hidden />
              Clear tab for new Run
            </button>
          </div>
          {copyToast && <p className={styles.copyToast}>{copyToast}</p>}
          {mode === 'n8n' && authChecked && !qaUser && (
            <p className={styles.errorBanner}>
              QA sign-in required to run. Use Register or Sign in (top-right).
            </p>
          )}
          {mode === 'n8n' && qaUser && (
            <p className={styles.modeBannerMuted}>
              Live: sheet prep → processing engine → portal sync as the sheet updates.
            </p>
          )}
          {mode === 'demo' && (
            <p className={styles.modeBannerMuted}>
              Demo mode — local animation only. Production uses the live engine on Render.
            </p>
          )}
          {!running && statusHint && !sheetRefreshing && (
            <p className={styles.statusHintMuted}>{statusHint}</p>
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
        )}

        {productPane === 'result' && product && lastRunTiming && !running && (
          <RunResultTiming
            timing={lastRunTiming}
            qaStatus={product.qaStatus}
            aiScore={product.aiScore ?? undefined}
            shopifyProductUrl={product.shopifyProductUrl}
            scrapeStatus={product.scrapeStatus}
            qaIssues={product.qaIssues}
          />
        )}

        {productPane === 'result' && product && (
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

        {productPane === 'result' && !product && (
          <p className={styles.statusHintMuted}>
            No result yet — run a URL on the Run tab, or use Restore last run / History.
          </p>
        )}
      </div>

      <aside className={styles.productAside}>
        {product && lastRunTiming && !running && productPane !== 'result' && (
          <RunResultTiming
            timing={lastRunTiming}
            compact
            qaStatus={product.qaStatus}
            aiScore={product.aiScore ?? undefined}
            shopifyProductUrl={product.shopifyProductUrl}
            scrapeStatus={product.scrapeStatus}
            qaIssues={product.qaIssues}
          />
        )}
        <div className={styles.previewHeaderRow}>
          <p className={styles.previewLabel}>Shopify admin preview</p>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={refreshShopifyPreview}
            disabled={running && !product}
            title="Reload preview images and optionally refresh from sheet"
          >
            <RefreshCw size={14} aria-hidden />
            Refresh preview
          </button>
        </div>
        <ShopifyPreviewCard
          product={product}
          live={!running && product != null}
          refreshKey={previewRefreshKey}
          preferredViewIndex={previewViewIndex}
          onCopy={copyToClipboard}
        />
      </aside>
    </div>
  );
}
