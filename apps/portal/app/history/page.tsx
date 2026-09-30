import { redirect } from 'next/navigation';

export const metadata = {
  title: 'Run history · ShopifyProductAdd',
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ url?: string }> };

/** Legacy path — History lives on the main portal History tab. */
export default async function HistoryPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = new URLSearchParams({ tab: 'history' });
  if (sp.url?.trim()) q.set('url', sp.url.trim());
  redirect(`/?${q.toString()}`);
}
