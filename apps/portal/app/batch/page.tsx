import { PortalShell } from '@/components/PortalShell';

export const metadata = {
  title: 'Batch · ShopifyProductAdd',
  robots: { index: false, follow: false },
};

export default function BatchPage() {
  return <PortalShell activeTab="batch" />;
}
