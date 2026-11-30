'use client';

import { Check, Palette } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { PORTAL_THEMES } from '@/lib/portal-themes';
import { usePortalTheme } from './ThemeProvider';
import styles from './portal.module.css';

export function ThemeSettings() {
  const { theme, setTheme } = usePortalTheme();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div className={styles.themeSettingsWrap} ref={wrapRef}>
      <button
        type="button"
        className={styles.themeSettingsBtn}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Appearance and theme"
        title="Theme"
        onClick={() => setOpen((v) => !v)}
      >
        <Palette size={17} aria-hidden />
      </button>
      {open ? (
        <div id={panelId} className={styles.themeSettingsPanel} role="dialog" aria-label="Choose theme">
          <p className={styles.themeSettingsHeading}>Appearance</p>
          <ul className={styles.themeSettingsList}>
            {PORTAL_THEMES.map((t) => {
              const active = theme === t.id;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    className={
                      active ? styles.themeOptionActive : styles.themeOption
                    }
                    onClick={() => {
                      setTheme(t.id);
                      setOpen(false);
                    }}
                  >
                    <span className={styles.themeSwatches} aria-hidden>
                      {t.swatches.map((c) => (
                        <span
                          key={c}
                          className={styles.themeSwatch}
                          style={{ background: c }}
                        />
                      ))}
                    </span>
                    <span className={styles.themeOptionText}>
                      <span className={styles.themeOptionLabel}>{t.label}</span>
                      <span className={styles.themeOptionDesc}>{t.description}</span>
                    </span>
                    {active ? (
                      <Check size={16} className={styles.themeOptionCheck} aria-hidden />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}