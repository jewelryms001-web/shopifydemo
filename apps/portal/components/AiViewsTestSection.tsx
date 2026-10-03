'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AiViewsProvider } from '@/lib/ai-views-provider';
import type { AiProviderTestReport } from '@/lib/ai-provider-test';
import styles from './portal.module.css';

type CatalogResponse = {
  status?: {
    provider: AiViewsProvider;
    configured: boolean;
    vision: string;
    available: AiViewsProvider[];
  };
  catalog?: { id: AiViewsProvider; label: string; recommendedImageModel: string; notes: string }[];
  modelsFromEnv?: Record<string, string>;
  error?: string;
};

const PROVIDERS: AiViewsProvider[] = [
  'gemini',
  'replicate',
  'leonardo',
  'openai',
  'fal',
  'stability',
  'mock',
];

export function AiViewsTestSection() {
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [provider, setProvider] = useState<AiViewsProvider>('replicate');
  const [includeImage, setIncludeImage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reports, setReports] = useState<AiProviderTestReport[]>([]);
  const [error, setError] = useState('');

  const loadCatalog = useCallback(async () => {
    const res = await fetch('/api/ai-views/providers');
    const data = (await res.json()) as CatalogResponse;
    if (!res.ok) {
      setError(data.error || 'Could not load provider catalog');
      return;
    }
    setCatalog(data);
    if (data.status?.provider) setProvider(data.status.provider);
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  async function runTest(all: boolean) {
    setLoading(true);
    setError('');
    setReports([]);
    const res = await fetch('/api/ai-views/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        all ? { all: true, includeImage } : { provider, includeImage },
      ),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error || 'Test request failed');
      return;
    }
    if (data.results) setReports(data.results as AiProviderTestReport[]);
    else if (data.report) setReports([data.report as AiProviderTestReport]);
  }

  const active = catalog?.status?.provider;

  return (
    <section className={styles.lookupHelp} style={{ marginTop: '1.5rem' }}>
      <h2 className={styles.lookupHeading}>AI views — test API keys (Render env)</h2>
      <p className={styles.lookupHelpText}>
        Uses keys already on <strong>Render</strong> — you do not paste secrets here. Pick a provider,
        run tests, read <strong>SUCCESS</strong> or error codes (
        <code className={styles.lookupCode}>BILLING_REQUIRED</code>,{' '}
        <code className={styles.lookupCode}>QUOTA_EXCEEDED</code>, etc.). Change provider on Render via{' '}
        <code className={styles.lookupCode}>PORTAL_AI_VIEWS_PROVIDER</code>.
      </p>

      {catalog?.status && (
        <p className={styles.lookupHint}>
          Active on Render: <strong>{catalog.status.provider}</strong> · vision:{' '}
          {catalog.status.vision} · configured: {String(catalog.status.configured)} · available:{' '}
          {catalog.status.available.join(', ') || 'none'}
        </p>
      )}

      {catalog?.modelsFromEnv && (
        <p className={styles.lookupHint}>
          Models from env: Gemini vision {catalog.modelsFromEnv.geminiVision}, Replicate{' '}
          {catalog.modelsFromEnv.replicateImage}, Leonardo {catalog.modelsFromEnv.leonardoImage}
        </p>
      )}

      <div className={styles.lookupPreviewFields}>
        <label className={styles.lookupHint}>
          Provider to test
          <select
            className={styles.lookupInput}
            value={provider}
            onChange={(e) => setProvider(e.target.value as AiViewsProvider)}
            disabled={loading}
          >
            {PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {p}
                {active === p ? ' (active on Render)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.lookupHint}>
          <input
            type="checkbox"
            checked={includeImage}
            onChange={(e) => setIncludeImage(e.target.checked)}
            disabled={loading}
          />{' '}
          Test 1 image (uses paid credit on Replicate / Leonardo / Gemini image)
        </label>
        <button
          type="button"
          className={styles.lookupPrimaryBtn}
          disabled={loading}
          onClick={() => runTest(false)}
        >
          {loading ? 'Testing…' : 'Run test'}
        </button>
        <button
          type="button"
          className={styles.lookupGhostBtn}
          disabled={loading}
          onClick={() => runTest(true)}
        >
          Test all configured
        </button>
      </div>

      {error && <p className={styles.lookupWarn}>{error}</p>}

      {catalog?.catalog && (
        <ul className={styles.lookupHelpList} style={{ marginTop: '0.75rem' }}>
          {catalog.catalog
            .filter((c) => c.id !== 'mock')
            .map((c) => (
              <li key={c.id}>
                <strong>{c.label}</strong> — recommended: {c.recommendedImageModel}. {c.notes}
              </li>
            ))}
        </ul>
      )}

      {reports.map((r) => (
        <div key={r.provider} className={styles.lookupPreview} style={{ marginTop: '1rem' }}>
          <h3 className={styles.lookupSubheading}>
            {r.provider}{' '}
            {r.activeOnRender && <span className={styles.lookupPill}>active on Render</span>}
            {r.ok ? (
              <span className={styles.lookupPill}>OK</span>
            ) : (
              <span className={styles.lookupWarn}>FAIL</span>
            )}
          </h3>
          <table className={styles.lookupHelpText} style={{ width: '100%', fontSize: '0.9rem' }}>
            <thead>
              <tr>
                <th align="left">Step</th>
                <th align="left">Code</th>
                <th align="left">Message</th>
              </tr>
            </thead>
            <tbody>
              {r.tests.map((t) => (
                <tr key={t.id}>
                  <td>{t.id}</td>
                  <td>{t.ok ? 'SUCCESS' : t.code}</td>
                  <td>{t.message.slice(0, 200)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}
