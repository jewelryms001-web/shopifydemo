'use client';

import { Copy, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_FEEDBACK_QUESTIONS } from '@/lib/feedback-defaults';
import type { FeedbackAgendaRow } from '@/lib/feedback-pg';
import { readJsonResponse } from '@/lib/fetch-json';
import portalStyles from './portal.module.css';
import styles from './feedback.module.css';

function formatWhen(iso: string | null) {
  if (!iso) return 'No date set';
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

function publicShareUrl(token: string) {
  if (typeof window === 'undefined') return `/feedback/s/${token}`;
  return `${window.location.origin}/feedback/s/${token}`;
}

export function FeedbackManageTab() {
  const [agendas, setAgendas] = useState<FeedbackAgendaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newWhen, setNewWhen] = useState('');
  const [useDefaults, setUseDefaults] = useState(true);
  const [customQuestions, setCustomQuestions] = useState('');
  const [newQuestionByAgenda, setNewQuestionByAgenda] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/feedback/agendas');
      const data = await readJsonResponse<{ agendas?: FeedbackAgendaRow[]; error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Load failed');
      setAgendas(data.agendas || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createAgenda() {
    const name = newName.trim();
    if (!name) {
      setError('Agenda name is required');
      return;
    }
    const questions = useDefaults
      ? undefined
      : customQuestions
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
    if (
      !useDefaults &&
      (!questions || questions.length === 0)
    ) {
      setError('Add at least one question line or enable default questions');
      return;
    }
    const ok = window.confirm(
      `Create feedback agenda “${name}”${useDefaults ? ` with ${DEFAULT_FEEDBACK_QUESTIONS.length} default questions` : ''}?`,
    );
    if (!ok) return;
    setError(null);
    try {
      const res = await fetch('/api/feedback/agendas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          scheduledAt: newWhen || null,
          useDefaultQuestions: useDefaults,
          questions,
        }),
      });
      const data = await readJsonResponse<{ agenda?: FeedbackAgendaRow; error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Create failed');
      setMessage('Agenda created — copy the public link below.');
      setNewName('');
      setNewWhen('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Create failed');
    }
  }

  async function saveAgendaMeta(agenda: FeedbackAgendaRow, name: string, scheduledAt: string) {
    const ok = window.confirm(`Save changes to agenda “${agenda.name}”?`);
    if (!ok) return;
    try {
      const res = await fetch(`/api/feedback/agendas/${agenda.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), scheduledAt: scheduledAt || null }),
      });
      const data = await readJsonResponse<{ error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Update failed');
      setMessage('Agenda updated.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    }
  }

  async function removeAgenda(agenda: FeedbackAgendaRow) {
    const ok = window.confirm(
      `Delete agenda “${agenda.name}” and all ${agenda.submissionCount} response(s)? This cannot be undone.`,
    );
    if (!ok) return;
    try {
      const res = await fetch(`/api/feedback/agendas/${agenda.id}`, { method: 'DELETE' });
      const data = await readJsonResponse<{ error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      setMessage('Agenda deleted.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    }
  }

  async function saveQuestion(agendaId: string, questionId: string, prompt: string) {
    const ok = window.confirm('Save this question text?');
    if (!ok) return;
    try {
      const res = await fetch(`/api/feedback/questions/${questionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await readJsonResponse<{ error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Update failed');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    }
  }

  async function removeQuestion(agenda: FeedbackAgendaRow, questionId: string) {
    if (agenda.questions.length <= 1) {
      setError('Each agenda needs at least one question.');
      return;
    }
    const ok = window.confirm('Delete this question? Existing scores for it will be removed.');
    if (!ok) return;
    try {
      const res = await fetch(`/api/feedback/questions/${questionId}`, { method: 'DELETE' });
      const data = await readJsonResponse<{ error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    }
  }

  async function addQuestion(agendaId: string) {
    const prompt = (newQuestionByAgenda[agendaId] || '').trim();
    if (!prompt) return;
    const ok = window.confirm(`Add question:\n“${prompt.slice(0, 120)}${prompt.length > 120 ? '…' : ''}”?`);
    if (!ok) return;
    try {
      const res = await fetch(`/api/feedback/agendas/${agendaId}/questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await readJsonResponse<{ error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Add failed');
      setNewQuestionByAgenda((m) => ({ ...m, [agendaId]: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Add failed');
    }
  }

  function copyLink(token: string) {
    const url = publicShareUrl(token);
    void navigator.clipboard.writeText(url);
    setMessage('Public link copied to clipboard.');
  }

  return (
    <div className={styles.manageLayout}>
      <div className={styles.manageToolbar}>
        <p className={styles.manageIntro}>
          URL-only management (not linked from Product / Lookups / Connect). Each agenda gets a
          shareable link — anyone with the URL can rate 1–10 on mobile. All CRUD actions ask for
          confirmation first.
        </p>
        <button
          type="button"
          className={portalStyles.ghostBtn}
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden />
          Refresh
        </button>
      </div>

      {message && <p className={portalStyles.statusHint}>{message}</p>}
      {error && <p className={portalStyles.errorBanner}>{error}</p>}

      <section className={styles.createPanel}>
        <h2>New feedback agenda</h2>
        <div className={styles.formGrid}>
          <div className={styles.formRow}>
            <label htmlFor="fb-name">Agenda name</label>
            <input
              id="fb-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Post-demo retro — March 2026"
            />
          </div>
          <div className={styles.formRow}>
            <label htmlFor="fb-when">Date & time (optional)</label>
            <input
              id="fb-when"
              type="datetime-local"
              value={newWhen}
              onChange={(e) => setNewWhen(e.target.value)}
            />
          </div>
          <label style={{ display: 'flex', gap: '0.45rem', alignItems: 'flex-start', fontSize: '0.72rem' }}>
            <input
              type="checkbox"
              checked={useDefaults}
              onChange={(e) => setUseDefaults(e.target.checked)}
            />
            Use starter questions (UI, n8n, team comms, objectives, overall)
          </label>
          {!useDefaults && (
            <div className={styles.formRow}>
              <label htmlFor="fb-custom-q">Questions (one per line)</label>
              <textarea
                id="fb-custom-q"
                rows={5}
                value={customQuestions}
                onChange={(e) => setCustomQuestions(e.target.value)}
                placeholder="One question per line…"
              />
            </div>
          )}
          {useDefaults && (
            <ul className={styles.questionDraftList}>
              {DEFAULT_FEEDBACK_QUESTIONS.map((q) => (
                <li key={q} style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                  {q}
                </li>
              ))}
            </ul>
          )}
          <button type="button" className={portalStyles.runBtn} onClick={() => void createAgenda()}>
            <Plus size={16} aria-hidden />
            Create agenda
          </button>
        </div>
      </section>

      {loading && agendas.length === 0 && (
        <p className={portalStyles.statusHintMuted}>Loading agendas…</p>
      )}

      <div className={styles.agendaList}>
        {agendas.map((agenda) => (
          <AgendaCard
            key={agenda.id}
            agenda={agenda}
            onCopy={() => copyLink(agenda.publicToken)}
            onDelete={() => void removeAgenda(agenda)}
            onSaveMeta={(name, when) => void saveAgendaMeta(agenda, name, when)}
            onSaveQuestion={(qid, prompt) => void saveQuestion(agenda.id, qid, prompt)}
            onDeleteQuestion={(qid) => void removeQuestion(agenda, qid)}
            newQuestion={newQuestionByAgenda[agenda.id] || ''}
            onNewQuestionChange={(v) =>
              setNewQuestionByAgenda((m) => ({ ...m, [agenda.id]: v }))
            }
            onAddQuestion={() => void addQuestion(agenda.id)}
          />
        ))}
      </div>
    </div>
  );
}

function AgendaCard(props: {
  agenda: FeedbackAgendaRow;
  onCopy: () => void;
  onDelete: () => void;
  onSaveMeta: (name: string, when: string) => void;
  onSaveQuestion: (questionId: string, prompt: string) => void;
  onDeleteQuestion: (questionId: string) => void;
  newQuestion: string;
  onNewQuestionChange: (v: string) => void;
  onAddQuestion: () => void;
}) {
  const { agenda } = props;
  const [editName, setEditName] = useState(agenda.name);
  const [editWhen, setEditWhen] = useState(
    agenda.scheduledAt ? agenda.scheduledAt.slice(0, 16) : '',
  );
  const [questionEdits, setQuestionEdits] = useState<Record<string, string>>({});

  useEffect(() => {
    setEditName(agenda.name);
    setEditWhen(agenda.scheduledAt ? agenda.scheduledAt.slice(0, 16) : '');
    const m: Record<string, string> = {};
    for (const q of agenda.questions) m[q.id] = q.prompt;
    setQuestionEdits(m);
  }, [agenda]);

  const avgById = Object.fromEntries(
    agenda.questionAverages.map((a) => [a.questionId, a]),
  );

  return (
    <article className={styles.agendaCard}>
      <div className={styles.agendaCardHead}>
        <div>
          <h3 className={styles.agendaTitle}>{agenda.name}</h3>
          <p className={styles.agendaMeta}>
            {formatWhen(agenda.scheduledAt)} · {agenda.submissionCount} response
            {agenda.submissionCount === 1 ? '' : 's'} · created{' '}
            {new Date(agenda.createdAt).toLocaleDateString()}
          </p>
        </div>
        <button type="button" className={styles.miniBtnDanger} onClick={props.onDelete}>
          <Trash2 size={12} aria-hidden /> Delete agenda
        </button>
      </div>

      <div className={styles.formGrid}>
        <div className={styles.formRow}>
          <label>Edit name</label>
          <input value={editName} onChange={(e) => setEditName(e.target.value)} />
        </div>
        <div className={styles.formRow}>
          <label>Edit date & time</label>
          <input
            type="datetime-local"
            value={editWhen}
            onChange={(e) => setEditWhen(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={portalStyles.ghostBtn}
          onClick={() => props.onSaveMeta(editName, editWhen)}
        >
          Save agenda details
        </button>
      </div>

      <div className={styles.shareRow}>
        <span className={styles.shareUrl}>{publicShareUrl(agenda.publicToken)}</span>
        <button type="button" className={styles.miniBtn} onClick={props.onCopy}>
          <Copy size={12} aria-hidden /> Copy link
        </button>
      </div>

      <ul className={styles.questionList}>
        {agenda.questions.map((q, i) => {
          const stat = avgById[q.id];
          return (
            <li key={q.id} className={styles.questionItem}>
              <span style={{ fontSize: '0.62rem', color: 'var(--muted)' }}>Q{i + 1}</span>
              <div className={styles.questionActions}>
                <button
                  type="button"
                  className={styles.miniBtn}
                  onClick={() =>
                    props.onSaveQuestion(q.id, questionEdits[q.id] ?? q.prompt)
                  }
                >
                  Save
                </button>
                <button
                  type="button"
                  className={styles.miniBtnDanger}
                  onClick={() => props.onDeleteQuestion(q.id)}
                >
                  Del
                </button>
              </div>
              <input
                value={questionEdits[q.id] ?? q.prompt}
                onChange={(e) =>
                  setQuestionEdits((m) => ({ ...m, [q.id]: e.target.value }))
                }
              />
              <span className={styles.questionStats}>
                {stat?.count
                  ? `Avg ${stat.average ?? '—'} / 10 (${stat.count} rating${stat.count === 1 ? '' : 's'})`
                  : 'No ratings yet'}
              </span>
            </li>
          );
        })}
      </ul>

      <div className={styles.addQuestionRow}>
        <input
          value={props.newQuestion}
          onChange={(e) => props.onNewQuestionChange(e.target.value)}
          placeholder="Add a new question…"
        />
        <button type="button" className={portalStyles.ghostBtn} onClick={props.onAddQuestion}>
          Add question
        </button>
      </div>
    </article>
  );
}
