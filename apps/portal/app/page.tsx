import { redirect } from 'next/navigation';
import { portalTabFromLegacyQuery, portalTabHref } from '@/lib/portal-nav';

type Props = { searchParams: Promise<{ tab?: string; url?: string }> };

/** Home — send legacy ?tab= links to path URLs; default Product tab. */
export default async function Home({ searchParams }: Props) {
  const sp = await searchParams;
  const legacyTab = portalTabFromLegacyQuery(sp.tab);
  if (legacyTab) {
    redirect(portalTabHref(legacyTab, legacyTab === 'history' && sp.url ? { url: sp.url } : undefined));
  }
  redirect('/product');
}
