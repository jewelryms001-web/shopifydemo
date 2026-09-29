import { DevPageShell } from '@/components/DevPageShell';
import { FeedbackManageTab } from '@/components/FeedbackManageTab';

export const metadata = {
  title: 'Feedback management · ShopifyProductAdd',
  robots: { index: false, follow: false },
};

export default function FeedbackManagePage() {
  return (
    <DevPageShell
      title="Feedback management"
      description="URL-only — create agendas, questions, and copy public 1–10 survey links (not linked from main portal tabs)."
    >
      <FeedbackManageTab />
    </DevPageShell>
  );
}
