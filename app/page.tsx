'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';
import { Header, type AppTab } from '@/components/Header';
import { PRESET_TOKENS, TokenSearchBar } from '@/components/TokenSearchBar';
import { SafetyReportView } from '@/components/SafetyReportView';
import { WalletScannerView } from '@/components/WalletScannerView';
import { BlinkPreviewView } from '@/components/BlinkPreviewView';
import { isValidSolanaMintFormat } from '@/lib/scoring';
import type { TokenSafetyReport, TrendingTokenItem } from '@/lib/types';

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<AppTab>('checker');
  const [selectedMint, setSelectedMint] = useState<string>(PRESET_TOKENS[0].mint);
  const [report, setReport] = useState<TokenSafetyReport | null>(null);
  const [loadingToken, setLoadingToken] = useState<boolean>(true);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const tokenRequest = useRef<AbortController | null>(null);

  const [trending, setTrending] = useState<TrendingTokenItem[]>([]);
  const [trendingLoading, setTrendingLoading] = useState<boolean>(true);
  const [dataTier, setDataTier] = useState<string>('CoinGecko Onchain API');

  const fetchTokenReport = useCallback(async (mint: string) => {
    tokenRequest.current?.abort();
    const request = new AbortController();
    tokenRequest.current = request;
    setSelectedMint(mint);
    setLoadingToken(true);
    setTokenError(null);
    try {
      const res = await fetch(`/api/token/${encodeURIComponent(mint)}`, { signal: request.signal });
      const data = (await res.json()) as TokenSafetyReport & { error?: string };
      if (request.signal.aborted) return;
      if (!res.ok) {
        throw new Error(data.error || 'Could not load token safety report');
      }
      setReport(data);
      if (data.dataTier) setDataTier(data.dataTier);
    } catch (err) {
      if (!request.signal.aborted) {
        setTokenError(err instanceof Error ? err.message : 'Failed to load token');
      }
    } finally {
      if (tokenRequest.current === request) {
        tokenRequest.current = null;
        setLoadingToken(false);
      }
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (tab === 'checker' || tab === 'wallet' || tab === 'blink') {
      setActiveTab(tab);
    }
    const mint = params.get('mint');
    fetchTokenReport(mint && isValidSolanaMintFormat(mint) ? mint : PRESET_TOKENS[0].mint);

    const trendingRequest = new AbortController();
    const loadTrending = async () => {
      setTrendingLoading(true);
      try {
        const res = await fetch('/api/trending', { signal: trendingRequest.signal });
        const data = (await res.json()) as {
          trending?: TrendingTokenItem[];
          dataTier?: string;
        };
        if (trendingRequest.signal.aborted) return;
        setTrending(data.trending ?? []);
        if (data.dataTier) setDataTier(data.dataTier);
      } catch {
        if (!trendingRequest.signal.aborted) setTrending([]);
      } finally {
        if (!trendingRequest.signal.aborted) setTrendingLoading(false);
      }
    };
    loadTrending();
    return () => {
      tokenRequest.current?.abort();
      tokenRequest.current = null;
      trendingRequest.abort();
    };
  }, [fetchTokenReport]);

  return (
    <div className="min-h-screen flex flex-col bg-[#070B12]">
      <Header activeTab={activeTab} onTabChange={setActiveTab} dataTier={dataTier} />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {activeTab === 'checker' && (
          <>
            <TokenSearchBar
              selectedMint={selectedMint}
              onSelectMint={fetchTokenReport}
              trending={trending}
              trendingLoading={trendingLoading}
              isLoadingToken={loadingToken}
            />

            {loadingToken ? (
              <div className="rounded-2xl border border-slate-800 bg-[#0F1623] p-12 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
                <p className="text-sm text-slate-300">
                  Verifying on-chain Solana authorities &amp; fetching CoinGecko pool metrics...
                </p>
              </div>
            ) : tokenError ? (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 flex items-center gap-3 text-rose-200">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <div className="text-sm">{tokenError}</div>
              </div>
            ) : report ? (
              <SafetyReportView
                key={report.mint}
                report={report}
                onOpenBlink={(mint) => {
                  setSelectedMint(mint);
                  setActiveTab('blink');
                }}
              />
            ) : null}
          </>
        )}

        {activeTab === 'wallet' && (
          <WalletScannerView
            onInspectToken={(mint) => {
              setActiveTab('checker');
              fetchTokenReport(mint);
            }}
          />
        )}

        {activeTab === 'blink' && (
          <BlinkPreviewView
            mint={selectedMint}
            onChangeMint={(mint) => {
              fetchTokenReport(mint);
            }}
          />
        )}
      </main>

      <footer className="border-t border-slate-800/80 bg-[#070B12] py-5 px-4 text-center text-xs text-slate-500">
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-400 hover:underline font-medium"
        >
          Powered by CoinGecko API
        </a>{' '}
        (Onchain DEX endpoints) &amp;{' '}
        <span className="text-slate-300 font-medium">Solana Mainnet RPC</span> · Built for
        Consumer Pre-Swap Protection · Not financial advice.
      </footer>
    </div>
  );
}
