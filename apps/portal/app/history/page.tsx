import { PortalShell } from '@/components/PortalShell';

export const metadata = {
  title: 'Run history · ShopifyProductAdd',
  robots: { index: false, follow: false },
};

export default function HistoryPage() {
  return <PortalShell activeTab="history" />;
}
