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
      description="Dev-only — Postgres run snapshots. Not shown in main navigation."
    >
      <HistoryTab />
    </DevPageShell>
  );
}
