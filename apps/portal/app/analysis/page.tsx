import { redirect } from 'next/navigation';

export const metadata = {
  title: 'Run analytics · ShopifyProductAdd',
  robots: { index: false, follow: false },
};

/** Legacy path — Analytics lives on the main portal Analytics tab. */
export default function AnalysisPage() {
  redirect('/?tab=analytics');
}
