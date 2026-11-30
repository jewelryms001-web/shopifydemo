'use client';

import { formatRunDurationLabel, formatRunFinishedLocal } from '@/lib/run-progress-ui';
import type { RunTimingSummary } from '@/lib/run-progress-ui';
import styles from './portal.module.css';

type Props = {
  timing: RunTimingSummary;
  /** Shorter layout for the preview column. */
  compact?: boolean;
};

export function RunResultTiming({ timing, compact }: Props) {
  return (
    <div
      className={[styles.runResultTiming, compact ? styles.runResultTimingCompact : '']
        .filter(Boolean)
        .join(' ')}
      role="status"
      aria-label={`Run completed in ${formatRunDurationLabel(timing.durationMs)} at ${formatRunFinishedLocal(timing.finishedAt)}`}
    >
      <span className={styles.runResultTimingLead}>Run completed in</span>
      <span className={styles.runResultTimingBadge}>{formatRunDurationLabel(timing.durationMs)}</span>
      <span className={styles.runResultTimingWhen}>{formatRunFinishedLocal(timing.finishedAt)}</span>
    </div>
  );
}