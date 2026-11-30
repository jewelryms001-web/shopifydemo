import { PortalShell } from '@/components/PortalShell';

export const metadata = {
  title: 'Quality · Qmerce',
  robots: { index: false, follow: false },
};

export default function QualityPage() {
  return <PortalShell activeTab="quality" />;
}