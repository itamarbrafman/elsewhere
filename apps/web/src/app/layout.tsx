import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppProviders } from '@/components/providers/app-providers';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'),
  title: 'Elsewhere — bring one memory back into focus',
  description: 'Share one memory, answer a few gentle questions, and hear it told back to you.',
  openGraph: {
    title: 'Elsewhere — bring one memory back into focus',
    description: 'Share one memory, answer a few gentle questions, and hear it told back to you.',
    type: 'website',
    images: [{ url: '/og.png', width: 1672, height: 941, alt: 'Elsewhere narrative studio' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Elsewhere — bring one memory back into focus',
    description: 'Share one memory, answer a few gentle questions, and hear it told back to you.',
    images: ['/og.png'],
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
