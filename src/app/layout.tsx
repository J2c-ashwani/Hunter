import type { Metadata } from 'next';
import './globals.css';
import { Navigation } from '@/components/Navigation';

export const metadata: Metadata = {
  title: 'Resilient Pasteur | Autonomous Zero-Cash Opportunity Hunter & Cash Capture Agent',
  description:
    'Continuously search 24/7 for legitimate, zero-cash, pre-determined reward internet opportunities with strict anti-fraud defense, money-per-minute scoring, and verified payout reconciliation.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#090d16] text-slate-100 antialiased min-h-screen flex">
        {/* Navigation Sidebar */}
        <Navigation />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
          <main className="flex-1">{children}</main>
        </div>
      </body>
    </html>
  );
}
