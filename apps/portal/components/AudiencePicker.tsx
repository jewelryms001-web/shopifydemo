'use client';

import {
  detectGenderFromUrl,
  resolveLookupGender,
  type AudienceChoice,
} from '@/lib/audience-gender';
import styles from './portal.module.css';

type Props = {
  url: string;
  choice: AudienceChoice;
  onChange: (choice: AudienceChoice) => void;
  disabled?: boolean;
};

const OPTIONS: { id: AudienceChoice; label: string }[] = [
  { id: 'auto', label: 'Auto (URL)' },
  { id: 'men', label: 'Men' },
  { id: 'women', label: 'Women' },
  { id: 'kids', label: 'Kids' },
];

export function AudiencePicker({ url, choice, onChange, disabled }: Props) {
  const trimmed = url.trim();
  const resolved = trimmed.startsWith('http')
    ? resolveLookupGender(trimmed, choice)
    : null;
  const detected = trimmed.startsWith('http') ? detectGenderFromUrl(trimmed) : null;

  return (
    <div className={styles.audienceBlock}>
      <div className={styles.audienceHead}>
        <span className={styles.audienceLabel}>Target audience</span>
        {detected && (
          <span className={styles.audienceDetected}>
            URL → {detected.charAt(0).toUpperCase() + detected.slice(1)}
          </span>
        )}
        {resolved?.ambiguous && choice === 'auto' && (
          <span className={styles.audienceWarn}>Ambiguous — pick Men, Women, or Kids</span>
        )}
      </div>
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

export function audienceGenderForApi(
  url: string,
  choice: AudienceChoice,
): { ok: true; audienceGender: 'men' | 'women' | 'kids' } | { ok: false; error: string } {
  const resolved = resolveLookupGender(url.trim(), choice);
  if (!resolved.canRun || !resolved.lookupGender) {
    return { ok: false, error: resolved.message || 'Choose target audience' };
  }
  return { ok: true, audienceGender: resolved.lookupGender };
}
