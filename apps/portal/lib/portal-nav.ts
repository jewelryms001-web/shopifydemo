export type PortalTab = 'product' | 'batch' | 'lookups' | 'credentials' | 'history' | 'analytics' | 'quality';

/** Canonical URL path for each main portal tab (shows in Chrome history & new tabs). */
export const PORTAL_TAB_PATH: Record<PortalTab, string> = {
  product: '/product',
  batch: '/batch',
  lookups: '/lookups',
  credentials: '/connect',
  history: '/history',
  analytics: '/analytics',
  quality: '/quality',
};

const PATH_TO_TAB: Record<string, PortalTab> = {
  '/product': 'product',
  '/batch': 'batch',
  '/lookups': 'lookups',
  '/connect': 'credentials',
  '/history': 'history',
  '/analytics': 'analytics',
  '/quality': 'quality',
};

const LEGACY_QUERY_TAB: Record<string, PortalTab> = {
  product: 'product',
  batch: 'batch',
  lookups: 'lookups',
  credentials: 'credentials',
  connect: 'credentials',
  history: 'history',
  analytics: 'analytics',
  quality: 'quality',
};

export function portalTabFromPath(pathname: string): PortalTab | null {
  const normalized = pathname.replace(/\/$/, '') || '/';
  if (normalized === '/') return 'product';
  return PATH_TO_TAB[normalized] ?? null;
}

export function portalTabFromLegacyQuery(tab: string | null | undefined): PortalTab | null {
  if (!tab?.trim()) return null;
  return LEGACY_QUERY_TAB[tab.trim().toLowerCase()] ?? null;
}

export function portalTabHref(tab: PortalTab, query?: Record<string, string | undefined>): string {
  const base = PORTAL_TAB_PATH[tab];
  if (!query) return base;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v?.trim()) q.set(k, v.trim());
  }
  const qs = q.toString();
  return qs ? `${base}?${qs}` : base;
}
