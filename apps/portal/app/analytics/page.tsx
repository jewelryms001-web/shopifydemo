import { PortalShell } from '@/components/PortalShell';

export const metadata = {
  title: 'Run analytics · ShopifyProductAdd',
  robots: { index: false, follow: false },
};

export default function AnalyticsPage() {
  return <PortalShell activeTab="analytics" />;
}
