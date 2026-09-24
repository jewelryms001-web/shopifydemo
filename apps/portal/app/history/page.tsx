import { Suspense } from 'react';
import { DevPageShell } from '@/components/DevPageShell';
import { HistoryTab } from '@/components/HistoryTab';

export const metadata = {
  title: 'Run history (dev) · ShopifyProductAdd',
  robots: { index: false, follow: false },
};

export default function HistoryPage() {
  return (
    <DevPageShell
      title="Run history"
      description="Dev-only — browse by URL, open competitor sites, full snapshot fields."
    >
      <Suspense fallback={<p>Loading history…</p>}>
        <HistoryTab />
      </Suspense>
    </DevPageShell>
  );
}
