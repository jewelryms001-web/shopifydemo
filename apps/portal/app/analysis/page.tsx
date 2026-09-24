import { DevPageShell } from '@/components/DevPageShell';
import { AnalysisTab } from '@/components/AnalysisTab';

export const metadata = {
  title: 'Run analytics (dev) · ShopifyProductAdd',
  robots: { index: false, follow: false },
};

export default function AnalysisPage() {
  return (
    <DevPageShell
      title="Run analytics"
      description="Dev-only — aggregates from saved snapshots. Not shown in main navigation."
    >
      <AnalysisTab />
    </DevPageShell>
  );
}
