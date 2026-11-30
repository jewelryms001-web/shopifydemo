'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { portalTabHref, type PortalTab } from '@/lib/portal-nav';
import {
  clearActiveJob,
  markWatchedJobOutcome,
  PORTAL_WATCHED_JOB_STORAGE_KEY,
  readWatchedJob,
  watchedJobIsStale,
  type PortalActiveJob,
  type PortalWatchedJob,
} from '@/lib/portal-session';
import styles from './portal.module.css';

const POLL_MS = 3000;
const DISMISS_KEY = 'portalWatchBannerDismissedJob';
const SHOWN_KEY = 'portalWatchBannerShownJob';
/** One short toast on the Product tab — not a sticky banner across tabs. */
const TOAST_MS = 8_000;

export const PORTAL_RUN_STARTED_EVENT = 'portal-run-started';

type BannerKind = 'finished' | 'failed';

function dismissKey(jobId: string) {
  return `${DISMISS_KEY}:${jobId}`;
}

function shownKey(jobId: string) {
  return `${SHOWN_KEY}:${jobId}`;
}

function shortUrl(url: string) {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname.length > 32 ? `${u.pathname.slice(0, 32)}…` : u.pathname);
  } catch {
    return url.slice(0, 48);
  }
}

function terminalAlreadyHandled(jobId: string) {
  if (typeof window === 'undefined') return true;
  return (
    Boolean(sessionStorage.getItem(dismissKey(jobId))) ||
    Boolean(sessionStorage.getItem(shownKey(jobId)))
  );
}

function markTerminalShown(jobId: string) {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(shownKey(jobId), '1');
}

export function RunWatchBanner() {
  const pathname = usePathname();
  const onProductTab = pathname === '/product' || pathname === '/';
  const [banner, setBanner] = useState<{ kind: BannerKind; url: string; jobId: string } | null>(
    null,
  );
  const [inProgressHint, setInProgressHint] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const clearToastTimer = useCallback(() => {
    if (toastTimerRef.current != null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const showProductToast = useCallback(
    (kind: BannerKind, job: PortalActiveJob) => {
      if (!onProductTab) return;
      if (terminalAlreadyHandled(job.jobId)) return;
      markTerminalShown(job.jobId);
      clearToastTimer();
      setBanner({ kind, url: job.url, jobId: job.jobId });
      toastTimerRef.current = window.setTimeout(() => {
        setBanner(null);
        toastTimerRef.current = null;
      }, TOAST_MS);
    },
    [clearToastTimer, onProductTab],
  );

  const applyTerminal = useCallback(
    (job: PortalActiveJob, kind: 'finished' | 'failed') => {
      markWatchedJobOutcome(job, kind === 'finished' ? 'complete' : 'failed');
      clearActiveJob();
      setInProgressHint(null);
      showProductToast(kind, job);
    },
    [showProductToast],
  );

  const maybeShowStoredOutcome = useCallback(
    (watched: PortalWatchedJob) => {
      if (watched.watching || watchedJobIsStale(watched)) return;
      if (watched.outcome !== 'complete' && watched.outcome !== 'failed') return;
      if (terminalAlreadyHandled(watched.jobId)) return;
      showProductToast(watched.outcome === 'complete' ? 'finished' : 'failed', watched);
    },
    [showProductToast],
  );

  const pollWatchedJob = useCallback(async () => {
    const watched = readWatchedJob();
    if (!watched || watchedJobIsStale(watched)) {
      setInProgressHint(null);
      return;
    }

    if (watched.watching) {
      clearToastTimer();
      setBanner(null);
    }

    if (!watched.watching) {
      if (onProductTab) {
        maybeShowStoredOutcome(watched);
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
  }, [applyTerminal, clearToastTimer, maybeShowStoredOutcome, onProductTab]);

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

  useEffect(() => {
    const onRunStarted = () => {
      clearToastTimer();
      setBanner(null);
    };
    window.addEventListener(PORTAL_RUN_STARTED_EVENT, onRunStarted);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== PORTAL_WATCHED_JOB_STORAGE_KEY || !e.newValue) return;
      try {
        const w = JSON.parse(e.newValue) as PortalWatchedJob;
        if (w.watching) onRunStarted();
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PORTAL_RUN_STARTED_EVENT, onRunStarted);
      window.removeEventListener('storage', onStorage);
      clearToastTimer();
    };
  }, [clearToastTimer]);

  useEffect(() => {
    if (!onProductTab) {
      clearToastTimer();
      setBanner(null);
    }
  }, [clearToastTimer, onProductTab]);

  function dismiss() {
    if (banner) sessionStorage.setItem(dismissKey(banner.jobId), '1');
    clearToastTimer();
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
      {onProductTab && banner && (
        <p className={styles.copyToast} role="status" style={{ margin: '0 0 0.75rem' }}>
          {banner.kind === 'finished' ? (
            <>
              Run finished for <strong>{shortUrl(banner.url)}</strong>. See History or Restore last
              run below.
            </>
          ) : (
            <>
              Run finished with QA issues for <strong>{shortUrl(banner.url)}</strong>. Open{' '}
              <Link href={portalTabHref('quality')}>Quality</Link> or{' '}
              <Link href={portalTabHref('history', { url: banner.url })}>History</Link>.
            </>
          )}{' '}
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={dismiss}
            style={{ marginLeft: '0.5rem' }}
          >
            Dismiss
          </button>
        </p>
      )}
    </>
  );
}