'use client';

import {
  detectGenderFromUrl,
  detectUnisexFromUrl,
  resolveLookupGender,
  type AudienceChoice,
  type AudienceGender,
} from '@/lib/audience-gender';
import type { ProductPeekAudience } from '@/lib/product-peek-types';
import styles from './portal.module.css';

/** What the server learned from the page (subset of ProductPeek returned by start/preview). */
export type PeekSuggestion = {
  ok: boolean;
  method?: string;
  error?: string;
  title?: string;
  productType?: string;
  audience: ProductPeekAudience;
};

type Props = {
  url: string;
  choice: AudienceChoice;
  onChange: (choice: AudienceChoice) => void;
  disabled?: boolean;
  /** Result of the last portal peek for this URL (from Check lookups / Run). */
  suggestion?: PeekSuggestion | null;
};

const OPTIONS: { id: AudienceChoice; label: string }[] = [
  { id: 'auto', label: 'Auto (URL / page)' },
  { id: 'men', label: 'Men' },
  { id: 'women', label: 'Women' },
  { id: 'kids', label: 'Kids' },
  { id: 'unisex', label: 'Unisex' },
];

const cap = (g: string) => g.charAt(0).toUpperCase() + g.slice(1);

export function AudiencePicker({ url, choice, onChange, disabled, suggestion }: Props) {
  const trimmed = url.trim();
  const resolved = trimmed.startsWith('http')
    ? resolveLookupGender(trimmed, choice)
    : null;
  const detected = trimmed.startsWith('http') ? detectGenderFromUrl(trimmed) : null;
  const unisexUrl = trimmed.startsWith('http') ? detectUnisexFromUrl(trimmed) : false;
  const ambiguous = Boolean(resolved?.ambiguous && choice === 'auto');
  const guess = suggestion?.audience ?? null;

  return (
    <div className={styles.audienceBlock}>
      <div className={styles.audienceHead}>
        <span className={styles.audienceLabel}>Target audience</span>
        {unisexUrl && choice === 'auto' && (
          <span className={styles.audienceWarn}>
            Unisex URL — pick Men, Women, or Unisex (no auto-guess on path alone)
          </span>
        )}
        {choice === 'unisex' && (
          <span className={styles.audienceDetected}>
            Sheet Target audience: Unisex · KMS uses page peek for Men/Women
          </span>
        )}
        {detected && (
          <span className={styles.audienceDetected}>URL → {cap(detected)}</span>
        )}
        {ambiguous && guess?.confident && guess.gender && (
          <span className={styles.audienceDetected} title={guess.evidence.join('; ')}>
            Page → {cap(guess.gender)} {guess.confidence}%
          </span>
        )}
        {ambiguous && guess && !guess.confident && guess.gender && (
          <span className={styles.audienceWarn} title={guess.evidence.join('; ')}>
            Page guess {cap(guess.gender)} {guess.confidence}% — too low, confirm below
          </span>
        )}
        {ambiguous && guess && !guess.gender && (
          <span className={styles.audienceWarn}>
            {suggestion?.ok
              ? 'No Men / Women / Kids words on the page — pick one'
              : `Page could not be read${suggestion?.error ? ` (${suggestion.error})` : ''} — pick one`}
          </span>
        )}
        {ambiguous && !guess && (
          <span className={styles.audienceWarn}>
            No /men/ /women/ /kids/ in URL — Run reads the page title to decide; pick one if you already know
          </span>
        )}
        {ambiguous && guess?.gender && (
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={() => onChange(guess.gender as AudienceGender)}
            disabled={disabled}
            title="Lock the page guess in as your choice"
          >
            Use {cap(guess.gender)}
          </button>
        )}
      </div>
      {suggestion?.title && (
        <p className={styles.statusHintMuted} title={suggestion.title}>
          Page title: <em>{suggestion.title}</em>
          {suggestion.productType ? ` · store type: ${suggestion.productType}` : ''}
        </p>
      )}
      <div className={styles.audienceBtnRow} role="group" aria-label="Target audience">
        {OPTIONS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={
              choice === id ? styles.audienceBtnActive : styles.audienceBtn
            }
            disabled={disabled}
            onClick={() => onChange(id)}
            aria-pressed={choice === id}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Audience to send to the API. A genderless URL on Auto is no longer a client-side block: the
 * server peeks the page and either runs with a confident guess or answers 400 with a suggestion.
 */
export function audienceGenderForApi(
  url: string,
  choice: AudienceChoice,
): {
  audienceGender: AudienceGender | null;
  audienceChoice: AudienceChoice;
  ambiguous: boolean;
} {
  const resolved = resolveLookupGender(url.trim(), choice);
  const ambiguous =
    choice === 'auto' ? resolved.ambiguous : choice === 'unisex' ? true : false;
  return {
    audienceGender: resolved.lookupGender,
    audienceChoice: choice,
    ambiguous,
  };
}
