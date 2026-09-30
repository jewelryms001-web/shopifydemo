import { redirect } from 'next/navigation';

export const metadata = {
  title: 'Run analytics · ShopifyProductAdd',
  robots: { index: false, follow: false },
};

/** Legacy path — use /analytics for the Analytics tab. */
export default function AnalysisPage() {
  redirect('/analytics');
}
