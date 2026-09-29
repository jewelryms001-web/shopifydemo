'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FeedbackQuestionRow } from '@/lib/feedback-pg';
import { readJsonResponse } from '@/lib/fetch-json';
import styles from './feedback.module.css';

type PublicAgenda = {
  id: string;
  name: string;
  scheduledAt: string | null;
  questions: FeedbackQuestionRow[];
};

export function PublicFeedbackSurvey({ token }: { token: string }) {
  const [agenda, setAgenda] = useState<PublicAgenda | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [name, setName] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/feedback/public/${encodeURIComponent(token)}`);
      const data = await readJsonResponse<{ agenda?: PublicAgenda; error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Survey not found');
      setAgenda(data.agenda || null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const questions = agenda?.questions ?? [];
  const total = questions.length;
  const current = questions[step];
  const progress = total > 0 ? ((step + (scores[current?.id ?? ''] ? 1 : 0)) / total) * 100 : 0;

  const allAnswered = useMemo(
    () => questions.every((q) => scores[q.id] >= 1 && scores[q.id] <= 10),
    [questions, scores],
  );

  async function submit() {
    if (!allAnswered) {
      setError('Please rate every question from 1 to 10.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/feedback/public/${encodeURIComponent(token)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scores, respondentLabel: name.trim() || undefined }),
      });
      const data = await readJsonResponse<{ error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Submit failed');
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className={styles.publicRoot}>
        <div className={styles.publicCard}>
          <p className={styles.publicWhen}>Loading survey…</p>
        </div>
      </div>
    );
  }

  if (!agenda) {
    return (
      <div className={styles.publicRoot}>
        <div className={styles.publicCard}>
          <p className={styles.publicError}>{error || 'Survey not found'}</p>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className={styles.publicRoot}>
        <div className={styles.publicCard}>
          <div className={styles.successPane}>
            <div className={styles.successIcon} aria-hidden>
              ✓
            </div>
            <h1 className={styles.publicTitle}>Thank you</h1>
            <p className={styles.publicWhen}>Your feedback was saved.</p>
          </div>
        </div>
      </div>
    );
  }

  const isLast = step >= total - 1;
  const selected = current ? scores[current.id] : undefined;

  return (
    <div className={styles.publicRoot}>
      <div className={styles.publicCard}>
        <p className={styles.publicBrand}>Project feedback</p>
        <h1 className={styles.publicTitle}>{agenda.name}</h1>
        {agenda.scheduledAt && (
          <p className={styles.publicWhen}>{new Date(agenda.scheduledAt).toLocaleString()}</p>
        )}

        <div className={styles.progressTrack} aria-hidden>
          <div className={styles.progressFill} style={{ width: `${Math.min(100, progress)}%` }} />
        </div>

        {error && <p className={styles.publicError}>{error}</p>}

        {total === 0 ? (
          <p className={styles.publicWhen}>No questions on this agenda yet.</p>
        ) : (
          <>
            <p className={styles.stepLabel}>
              Question {step + 1} of {total}
            </p>
            <p className={styles.questionPrompt} key={current.id}>
              {current.prompt}
            </p>

            <div className={styles.scoreGrid} role="group" aria-label="Score 1 to 10">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`${styles.scoreBtn} ${selected === n ? styles.scoreBtnSelected : ''}`}
                  onClick={() => {
                    setScores((s) => ({ ...s, [current.id]: n }));
                    if (!isLast) {
                      window.setTimeout(() => setStep((st) => Math.min(st + 1, total - 1)), 220);
                    }
                  }}
                  aria-pressed={selected === n}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className={styles.scoreLegend}>
              <span>1 — low</span>
              <span>10 — high</span>
            </div>

            {isLast && (
              <>
                <input
                  className={styles.optionalName}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name or team (optional)"
                  autoComplete="name"
                />
                <div className={styles.navRow}>
                  <button
                    type="button"
                    className={styles.navBtn}
                    disabled={step === 0}
                    onClick={() => setStep((s) => Math.max(0, s - 1))}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className={styles.navBtnPrimary}
                    disabled={!allAnswered || submitting}
                    onClick={() => void submit()}
                  >
                    {submitting ? 'Sending…' : 'Submit feedback'}
                  </button>
                </div>
              </>
            )}

            {!isLast && (
              <div className={styles.navRow}>
                <button
                  type="button"
                  className={styles.navBtn}
                  disabled={step === 0}
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                >
                  Back
                </button>
                <button
                  type="button"
                  className={styles.navBtnPrimary}
                  disabled={!selected}
                  onClick={() => setStep((s) => Math.min(s + 1, total - 1))}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
