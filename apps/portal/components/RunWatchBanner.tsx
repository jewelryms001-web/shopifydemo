'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { portalTabHref, type PortalTab } from '@/lib/portal-nav';
import {
  clearActiveJob,
  markWatchedJobOutcome,
  readWatchedJob,
  watchedJobIsStale,
  type PortalActiveJob,
} from '@/lib/portal-session';
import styles from './portal.module.css';

const POLL_MS = 3000;
const DISMISS_KEY = 'portalWatchBannerDismissedJob';

type BannerKind = 'finished' | 'failed' | 'in_progress';

function dismissKey(jobId: string) {
  return `${DISMISS_KEY}:${jobId}`;
}

function shortUrl(url: string) {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname.length > 32 ? `${u.pathname.slice(0, 32)}…` : u.pathname);
  } catch {
    return url.slice(0, 48);
  }
}

export function RunWatchBanner() {
  const pathname = usePathname();
  const onProductTab = pathname === '/product' || pathname === '/';
  const [banner, setBanner] = useState<{ kind: BannerKind; url: string; jobId: string } | null>(null);
  const [inProgressHint, setInProgressHint] = useState<string | null>(null);

  const applyTerminal = useCallback((job: PortalActiveJob, kind: 'finished' | 'failed') => {
    markWatchedJobOutcome(job, kind === 'finished' ? 'complete' : 'failed');
    clearActiveJob();
    if (typeof window !== 'undefined' && sessionStorage.getItem(dismissKey(job.jobId))) return;
    setBanner({ kind, url: job.url, jobId: job.jobId });
    setInProgressHint(null);
  }, []);

  const pollWatchedJob = useCallback(async () => {
    const watched = readWatchedJob();
    if (!watched || watchedJobIsStale(watched)) {
      setInProgressHint(null);
      return;
    }
    if (!watched.watching) {
      if (watched.outcome === 'complete' || watched.outcome === 'failed') {
        if (!sessionStorage.getItem(dismissKey(watched.jobId))) {
          setBanner({
            kind: watched.outcome === 'complete' ? 'finished' : 'failed',
            url: watched.url,
            jobId: watched.jobId,
          });
        }
      }
      return;
    }

    if (!onProductTab) {
      setInProgressHint(`Run in progress — ${shortUrl(watched.url)}`);
    } else {
      setInProgressHint(null);
    }

    try {
      const res = await fetch(`/api/jobs/${watched.jobId}`);
      const data = await res.json();
      if (!res.ok) return;

      if (data.status === 'complete' && data.product) {
        applyTerminal(watched, 'finished');
        return;
      }
      if (data.status === 'failed') {
        applyTerminal(watched, 'failed');
        return;
      }
      if (data.sheetOutcome === 'qa_failed' || data.qaFailedForJob) {
        applyTerminal(watched, 'failed');
      }
    } catch {
      /* network — retry on next tick */
    }
  }, [applyTerminal, onProductTab]);

  useEffect(() => {
    pollWatchedJob();
    const watched = readWatchedJob();
    if (!watched?.watching) return undefined;
    const id = window.setInterval(pollWatchedJob, POLL_MS);
    return () => window.clearInterval(id);
  }, [pollWatchedJob]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') pollWatchedJob();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [pollWatchedJob]);

  function dismiss() {
    if (banner) sessionStorage.setItem(dismissKey(banner.jobId), '1');
    setBanner(null);
  }

  const productHref = portalTabHref('product' as PortalTab);

  return (
    <>
      {inProgressHint && !banner && (
        <div className={styles.modeBannerMuted} style={{ margin: '0 0 0.75rem' }}>
          {inProgressHint} —{' '}
          <Link href={productHref} className={styles.historyNavOpen}>
            Open Product
          </Link>{' '}
          to watch progress, or stay on this tab (we keep checking in the background).
        </div>
      )}
      {banner && (
        <div className={styles.modeBanner} style={{ margin: '0 0 0.75rem' }}>
          <p style={{ margin: 0 }}>
            {banner.kind === 'finished' && (
              <>
                Run finished for <strong>{shortUrl(banner.url)}</strong> — open Product or History to review.
              </>
            )}
            {banner.kind === 'failed' && (
              <>
                Run ended with QA fail for <strong>{shortUrl(banner.url)}</strong> — check Quality or History.
              </>
            )}
            {banner.kind === 'in_progress' && <>Run still in progress for {shortUrl(banner.url)}.</>}
          </p>
          <p style={{ margin: '0.5rem 0 0', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link href={productHref} className={styles.textToolBtn}>
              Product tab
            </Link>
            <Link
              href={portalTabHref('history', { url: banner.url })}
              className={styles.textToolBtn}
            >
              History
            </Link>
            <button type="button" className={styles.textToolBtn} onClick={dismiss}>
              Dismiss
            </button>
          </p>
        </div>
      )}
    </>
  );
}