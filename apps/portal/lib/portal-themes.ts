/** Portal UI themes — persisted in localStorage (`qmmerce-portal-theme`). */

export type PortalThemeId = 'qmmerce' | 'quantanite' | 'light';

export type PortalThemeMeta = {
  id: PortalThemeId;
  label: string;
  description: string;
  /** Swatches for the settings picker (hex) */
  swatches: [string, string, string];
};

/** Dragnet / Quantanite deck (Nov 2026) — extracted from brand slide */
export const QUANTANITE_COLOR_PLATE = {
  navyDeep: '#0a1f47',
  navyMid: '#123a7a',
  violetBridge: '#5b2d8e',
  magentaCore: '#e5007e',
  magentaGlow: '#ff2d9a',
  white: '#ffffff',
  mutedOnDark: '#b8c4e0',
} as const;

export const PORTAL_THEMES: PortalThemeMeta[] = [
  {
    id: 'qmmerce',
    label: "Q'mmerce",
    description: 'Default dark — lime & violet accents',
    swatches: ['#08080d', '#c8f542', '#7c6cff'],
  },
  {
    id: 'quantanite',
    label: 'Quantanite',
    description: 'Dragnet deck — navy to magenta',
    swatches: [QUANTANITE_COLOR_PLATE.navyDeep, QUANTANITE_COLOR_PLATE.magentaCore, QUANTANITE_COLOR_PLATE.white],
  },
  {
    id: 'light',
    label: 'Light',
    description: 'White screen — high contrast for daytime',
    swatches: ['#f4f6fb', '#2563eb', '#0f172a'],
  },
];

export const PORTAL_THEME_STORAGE_KEY = 'qmmerce-portal-theme';

export function isPortalThemeId(v: string): v is PortalThemeId {
  return v === 'qmmerce' || v === 'quantanite' || v === 'light';
}