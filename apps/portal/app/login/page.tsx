import { QaAuthForm } from '@/components/QaAuthForm';
import styles from '@/components/portal.module.css';

export const metadata = {
  title: 'QA sign in · ShopifyProductAdd',
};

export default function LoginPage() {
  return (
    <div className={styles.shellWide}>
      <QaAuthForm mode="login" />
    </div>
  );
}
