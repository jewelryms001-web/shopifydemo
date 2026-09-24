import { QaAuthForm } from '@/components/QaAuthForm';
import styles from '@/components/portal.module.css';

export const metadata = {
  title: 'QA registration · ShopifyProductAdd',
};

export default function RegisterPage() {
  return (
    <div className={styles.shellWide}>
      <QaAuthForm mode="register" />
    </div>
  );
}
