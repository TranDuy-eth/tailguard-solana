import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { SolanaProvider } from '@/components/SolanaProvider';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans'
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono'
});

export const metadata: Metadata = {
  title: 'TailGuard — Plain-Language Solana Pre-Swap Safety Checker',
  description:
    'Check any Solana long-tail token before you swap. Combines Solana RPC Mint/Freeze verification with CoinGecko Onchain liquidity, pool age, holder distribution, and Solana Blinks.',
  icons: {
    icon: '/icon.svg'
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#070B12] text-slate-100 antialiased selection:bg-emerald-500/30">
        <SolanaProvider>{children}</SolanaProvider>
      </body>
    </html>
  );
}
