'use client';

import {
  buildRunOutcomeSummary,
  formatRunDurationLabel,
  formatRunFinishedLocal,
  type RunOutcomeVariant,
  type RunTimingSummary,
} from '@/lib/run-progress-ui';
import styles from './portal.module.css';

type Props = RunOutcomeProps;

function outcomeClass(variant: RunOutcomeVariant): string {
  if (variant === 'pass') return styles.runOutcomePass;
  return styles.runOutcomeFail;
}

export type RunOutcomeProps = {
  timing: RunTimingSummary;
  qaStatus?: string;
  aiScore?: string | number;
  shopifyProductUrl?: string;
  scrapeStatus?: string;
  qaIssues?: string;
  compact?: boolean;
};

export function RunResultTiming({
  timing,
  qaStatus,
  aiScore,
  shopifyProductUrl,
  scrapeStatus,
  qaIssues,
  compact,
}: Props) {
  const outcome = buildRunOutcomeSummary({
    qaStatus,
    aiScore,
    shopifyProductUrl,
    scrapeStatus,
    qaIssues,
  });

  return (
    <div className={styles.runResultTimingWrap}>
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
      {outcome ? <RunOutcomeBlock outcome={outcome} compact={Boolean(compact)} /> : null}
    </div>
  );
}

function RunOutcomeBlock({
  outcome,
  compact,
}: {
  outcome: NonNullable<ReturnType<typeof buildRunOutcomeSummary>>;
  compact: boolean;
}) {
  return (
    <div
      className={[
        styles.runOutcomeBox,
        outcomeClass(outcome.variant),
        compact ? styles.runOutcomeBoxCompact : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <p className={styles.runOutcomeLead}>{outcome.lead}</p>
      <p className={styles.runOutcomeDetail}>{outcome.detail}</p>
      {outcome.nextSteps.length > 0 ? (
        <ul className={styles.runOutcomeSteps}>
          {outcome.nextSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}