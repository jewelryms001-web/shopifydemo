import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ShopifyProductAdd Portal',
  description: 'Credentials and workflow control — enterprise SaaS shell (pilot: n8n + Google Sheets)',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
