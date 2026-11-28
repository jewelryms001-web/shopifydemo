'use client';

import { formatRunDurationLabel, formatRunFinishedLocal } from '@/lib/run-progress-ui';
import styles from './portal.module.css';

type Props = {
  durationMs: number;
  finishedAt?: string | null;
  /** Table cell vs inline detail banner. */
  variant?: 'table' | 'detail';
  qaFail?: boolean;
};

export function HistoryRunDuration({
  durationMs,
  finishedAt,
  variant = 'table',
  qaFail = false,
}: Props) {
  const badgeClass = [
    styles.historyDurationBadge,
    qaFail ? styles.historyDurationBadgeFail : styles.historyDurationBadgePass,
    variant === 'detail' ? styles.historyDurationBadgeDetail : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (variant === 'detail') {
    return (
      <div
        className={[styles.runResultTiming, qaFail ? styles.runResultTimingFail : ''].filter(Boolean).join(' ')}
        role="status"
      >
        <span className={styles.runResultTimingLead}>Run time</span>
        <span className={styles.runResultTimingBadge}>{formatRunDurationLabel(durationMs)}</span>
        {finishedAt ? (
          <span className={styles.runResultTimingWhen}>{formatRunFinishedLocal(finishedAt)}</span>
        ) : null}
      </div>
    );
  }

  return (
    <div className={styles.historyDurationCell}>
      <span className={badgeClass}>{formatRunDurationLabel(durationMs)}</span>
      {finishedAt ? (
        <span className={styles.historyDurationWhen}>{formatRunFinishedLocal(finishedAt)}</span>
      ) : null}
    </div>
  );
}