import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppProviders } from '@/components/providers/app-providers';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'),
  title: 'Elsewhere — memories into screenplays',
  description: 'Create memory albums, order them on a timeline, and build a screenplay from what happened.',
  openGraph: {
    title: 'Elsewhere — memories into screenplays',
    description: 'Create memory albums, order them on a timeline, and build a screenplay from what happened.',
    type: 'website',
    images: [{ url: '/og.png', width: 1672, height: 941, alt: 'Elsewhere narrative studio' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Elsewhere — memories into screenplays',
    description: 'Create memory albums, order them on a timeline, and build a screenplay from what happened.',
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
