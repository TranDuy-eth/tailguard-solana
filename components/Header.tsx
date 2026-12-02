'use client';

import dynamic from 'next/dynamic';
import { ShieldCheck, Wallet, Zap } from 'lucide-react';

const WalletMultiButton = dynamic(
  () => import('@solana/wallet-adapter-react-ui').then((mod) => mod.WalletMultiButton),
  {
    ssr: false,
    loading: () => (
      <div className="h-10 w-36 rounded-xl bg-slate-800/80 border border-slate-700/60 animate-pulse" />
    )
  }
);

export type AppTab = 'checker' | 'wallet' | 'blink';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  dataTier: string;
}

export function Header({ activeTab, onTabChange, dataTier }: HeaderProps) {
  const tabs: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'checker',
      label: 'Pre-Swap Checker',
      icon: <ShieldCheck className="w-4 h-4" />
    },
    {
      id: 'wallet',
      label: 'Wallet Risk X-Ray',
      icon: <Wallet className="w-4 h-4" />
    },
    {
      id: 'blink',
      label: 'Solana Blink',
      icon: <Zap className="w-4 h-4" />
    }
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070B12]/90 backdrop-blur-xl">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/icon.svg"
            alt="TailGuard Logo"
            className="w-9 h-9 rounded-xl shadow-lg shadow-emerald-500/10"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">TailGuard</span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {dataTier}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Plain-language Solana token safety before you swap
            </p>
          </div>
        </div>

        <nav
          aria-label="Primary sections"
          className="flex items-center rounded-xl bg-[#0F1623] p-1 border border-slate-800/80"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-tab={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-all ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <WalletMultiButton />
        </div>
      </div>
    </header>
  );
}
