import type { Metadata } from 'next';
import { Providers } from './providers';
import './globals.css';

export const metadata: Metadata = {
  title: "Q'mmerce",
  description: 'Competitor URL to Shopify draft — lookups, listing copy, and product images.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="qmmerce" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var k='qmmerce-portal-theme';var v=localStorage.getItem(k);if(v==='quantanite'||v==='light'||v==='qmmerce')document.documentElement.dataset.theme=v;}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
