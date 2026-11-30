'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  isPortalThemeId,
  PORTAL_THEME_STORAGE_KEY,
  type PortalThemeId,
} from '@/lib/portal-themes';

type ThemeContextValue = {
  theme: PortalThemeId;
  setTheme: (id: PortalThemeId) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): PortalThemeId {
  if (typeof window === 'undefined') return 'qmmerce';
  try {
    const raw = localStorage.getItem(PORTAL_THEME_STORAGE_KEY);
    if (raw && isPortalThemeId(raw)) return raw;
  } catch {
    /* private mode */
  }
  return 'qmmerce';
}

function applyThemeToDom(id: PortalThemeId) {
  document.documentElement.dataset.theme = id;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<PortalThemeId>('qmmerce');

  useEffect(() => {
    const stored = readStoredTheme();
    setThemeState(stored);
    applyThemeToDom(stored);
  }, []);

  const setTheme = useCallback((id: PortalThemeId) => {
    setThemeState(id);
    applyThemeToDom(id);
    try {
      localStorage.setItem(PORTAL_THEME_STORAGE_KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function usePortalTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('usePortalTheme must be used within ThemeProvider');
  return ctx;
}