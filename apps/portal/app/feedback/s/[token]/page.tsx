import { PublicFeedbackSurvey } from '@/components/PublicFeedbackSurvey';

export const metadata = {
  title: 'Project feedback · ShopifyProductAdd',
  description: 'Rate the portal demo project (1–10).',
};

type Props = { params: Promise<{ token: string }> };

export default async function PublicFeedbackPage({ params }: Props) {
  const { token } = await params;
  return <PublicFeedbackSurvey token={token} />;
}
