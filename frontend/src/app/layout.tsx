import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sleep Tracker',
  description: 'Log and review your sleep sessions',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <div className="max-w-3xl mx-auto px-6 py-8">{children}</div>
      </body>
    </html>
  );
}
