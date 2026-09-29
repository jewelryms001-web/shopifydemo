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

type IdentityMode = 'unset' | 'named' | 'anonymous';

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function PublicFeedbackSurvey({ token }: { token: string }) {
  const [agenda, setAgenda] = useState<PublicAgenda | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [identityMode, setIdentityMode] = useState<IdentityMode>('unset');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [step, setStep] = useState(0);
  const [scores, setScores] = useState<Record<string, number>>({});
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
  const onIdentityStep = identityMode === 'unset';
  const current = onIdentityStep ? undefined : questions[step];
  const questionProgress = total > 0 ? step + (current && scores[current.id] ? 1 : 0) : 0;
  const progress = onIdentityStep
    ? 0
    : total > 0
      ? (questionProgress / total) * 100
      : 0;

  const allAnswered = useMemo(
    () => questions.every((q) => scores[q.id] >= 1 && scores[q.id] <= 10),
    [questions, scores],
  );

  function continueWithName() {
    setError(null);
    const n = name.trim();
    const e = email.trim();
    if (!n) {
      setError('Enter your name or tap Continue anonymously.');
      return;
    }
    if (!e || !isValidEmail(e)) {
      setError('Enter a valid email or tap Continue anonymously.');
      return;
    }
    setIdentityMode('named');
    setStep(0);
  }

  function continueAnonymous() {
    setError(null);
    setName('');
    setEmail('');
    setIdentityMode('anonymous');
    setStep(0);
  }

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
        body: JSON.stringify({
          scores,
          anonymous: identityMode === 'anonymous',
          name: identityMode === 'named' ? name.trim() : undefined,
          email: identityMode === 'named' ? email.trim() : undefined,
        }),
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

  const isLast = !onIdentityStep && step >= total - 1;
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

        {onIdentityStep ? (
          <div className={styles.identityBlock}>
            <p className={styles.stepLabel}>Before we start</p>
            <p className={styles.questionPrompt}>Your name and email help us follow up — or stay anonymous.</p>
            <label className={styles.fieldLabel} htmlFor="fb-respondent-name">
              Name
            </label>
            <input
              id="fb-respondent-name"
              className={styles.optionalName}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
              autoComplete="name"
            />
            <label className={styles.fieldLabel} htmlFor="fb-respondent-email">
              Email
            </label>
            <input
              id="fb-respondent-email"
              className={styles.optionalName}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              type="email"
              autoComplete="email"
            />
            <div className={styles.navRow}>
              <button type="button" className={styles.navBtnPrimary} onClick={continueWithName}>
                Continue with name
              </button>
            </div>
            <button type="button" className={styles.anonymousBtn} onClick={continueAnonymous}>
              Continue anonymously
            </button>
          </div>
        ) : total === 0 ? (
          <p className={styles.publicWhen}>No questions on this agenda yet.</p>
        ) : (
          <>
            {identityMode === 'anonymous' && (
              <p className={styles.anonymousBadge}>Submitting anonymously</p>
            )}
            {identityMode === 'named' && (
              <p className={styles.namedBadge}>
                {name.trim()} · {email.trim()}
              </p>
            )}

            <p className={styles.stepLabel}>
              Question {step + 1} of {total}
            </p>
            <p className={styles.questionPrompt} key={current!.id}>
              {current!.prompt}
            </p>

            <div className={styles.scoreGrid} role="group" aria-label="Score 1 to 10">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`${styles.scoreBtn} ${selected === n ? styles.scoreBtnSelected : ''}`}
                  onClick={() => {
                    setScores((s) => ({ ...s, [current!.id]: n }));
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

            {isLast ? (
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
            ) : (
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
