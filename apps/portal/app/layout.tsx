import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: "Q'mmerce",
  description: 'Competitor URL to Shopify draft — lookups, listing copy, and product images.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
