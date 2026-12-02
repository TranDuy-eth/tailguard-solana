'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Search, Flame, Loader2, ArrowUpRight } from 'lucide-react';
import type { SearchResultItem, TrendingTokenItem } from '@/lib/types';

export const PRESET_TOKENS = [
  {
    symbol: 'JUP',
    name: 'Jupiter',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
  },
  {
    symbol: 'BONK',
    name: 'Bonk',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
  },
  {
    symbol: 'WIF',
    name: 'dogwifhat',
    mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'
  },
  {
    symbol: 'PYTH',
    name: 'Pyth Network',
    mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3'
  }
];

interface TokenSearchBarProps {
  selectedMint: string;
  onSelectMint: (mint: string) => void;
  trending: TrendingTokenItem[];
  trendingLoading: boolean;
  isLoadingToken: boolean;
}

export function TokenSearchBar({
  selectedMint,
  onSelectMint,
  trending,
  trendingLoading,
  isLoadingToken
}: TokenSearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        const data = (await res.json()) as { results?: SearchResultItem[] };
        setResults(data.results ?? []);
        setOpenDropdown(true);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (trimmed.length >= 32 && trimmed.length <= 48 && !trimmed.includes(' ')) {
      setOpenDropdown(false);
      onSelectMint(trimmed);
      return;
    }
    if (results.length > 0) {
      setOpenDropdown(false);
      onSelectMint(results[0].mint);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-b from-[#0F1623] to-[#0B101B] p-5 sm:p-7 shadow-2xl">
        <div className="max-w-3xl mx-auto text-center space-y-2 mb-5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Check any Solana token in plain English before you swap
          </h1>
          <p className="text-sm sm:text-base text-slate-400">
            Instant Mint &amp; Freeze verification on Solana RPC combined with live CoinGecko
            liquidity, pool age, holder spread, and sell-pressure signals.
          </p>
        </div>

        <div ref={containerRef} className="relative max-w-3xl mx-auto">
          <form onSubmit={handleSubmit} className="relative flex items-center">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={query}
              onFocus={() => results.length > 0 && setOpenDropdown(true)}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Paste any Solana token mint address or search by symbol (e.g. JUP, BONK, WIF)..."
              aria-label="Search Solana token or paste mint address"
              className="w-full rounded-xl bg-[#070B12] border border-slate-700/80 pl-12 pr-32 py-3.5 text-sm sm:text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/80 focus:ring-2 focus:ring-emerald-500/20 transition"
            />
            <button
              type="submit"
              disabled={isLoadingToken || !query.trim()}
              className="absolute right-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-semibold text-xs sm:text-sm px-4 py-2 transition flex items-center gap-1.5"
            >
              {searching || isLoadingToken ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <span>Check Token</span>
              )}
            </button>
          </form>

          {openDropdown && results.length > 0 && (
            <div className="absolute left-0 right-0 mt-2 z-30 rounded-xl border border-slate-700/80 bg-[#0F1623] shadow-2xl overflow-hidden divide-y divide-slate-800/80">
              {results.map((item) => (
                <button
                  key={item.mint}
                  type="button"
                  onClick={() => {
                    setOpenDropdown(false);
                    setQuery('');
                    onSelectMint(item.mint);
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-800/70 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.symbol}
                        className="w-8 h-8 rounded-full bg-slate-800 object-cover"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300">
                        {item.symbol.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white text-sm">{item.symbol}</span>
                        <span className="text-xs text-slate-400 truncate">{item.name}</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        {item.mint}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-4">
                    <div className="text-xs font-semibold text-slate-200">
                      Liq ${Math.round(item.liquidityUsd).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {item.dex} · {item.poolAgeLabel}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick Presets */}
        <div className="max-w-3xl mx-auto mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs text-slate-500 mr-1">Popular checks:</span>
          {PRESET_TOKENS.map((preset) => {
            const active = selectedMint === preset.mint;
            return (
              <button
                key={preset.mint}
                type="button"
                data-preset={preset.symbol}
                onClick={() => onSelectMint(preset.mint)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                  active
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                    : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {preset.symbol} <span className="text-slate-500 font-normal">({preset.name})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Trending Long-Tail Solana Tokens Strip */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#0B111D] p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-300">
              Live Trending Long-Tail Solana Pools (CoinGecko Onchain)
            </h2>
          </div>
          <span className="text-[11px] text-slate-500 hidden sm:inline">
            Click any trending token to run a full safety audit
          </span>
        </div>

        {trendingLoading ? (
          <div className="flex gap-3 overflow-x-auto pb-1">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-16 w-48 shrink-0 rounded-xl bg-slate-800/50 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {trending.map((item, idx) => {
              const isSelected = selectedMint === item.mint;
              const riskBadge =
                item.quickRisk === 'HIGH'
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  : item.quickRisk === 'MEDIUM'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

              return (
                <button
                  key={item.mint}
                  type="button"
                  data-trending-idx={idx}
                  onClick={() => onSelectMint(item.mint)}
                  className={`shrink-0 min-w-[195px] rounded-xl p-2.5 border text-left transition flex flex-col gap-1.5 ${
                    isSelected
                      ? 'bg-emerald-500/10 border-emerald-400/60'
                      : 'bg-[#0F1623] border-slate-800/90 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.symbol}
                          className="w-6 h-6 rounded-full bg-slate-800 object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-300 shrink-0">
                          {item.symbol.slice(0, 2)}
                        </div>
                      )}
                      <span className="text-xs font-bold text-white truncate">
                        {item.symbol}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${riskBadge}`}
                    >
                      {item.quickRisk}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      Liq{' '}
                      {item.liquidityUsd >= 1_000_000
                        ? `$${(item.liquidityUsd / 1_000_000).toFixed(1)}M`
                        : item.liquidityUsd >= 1000
                          ? `$${(item.liquidityUsd / 1000).toFixed(0)}K`
                          : `$${Math.round(item.liquidityUsd)}`}
                    </span>
                    <span
                      className={`flex items-center gap-0.5 font-medium ${
                        item.priceChange24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {item.priceChange24hPct >= 0 ? '+' : ''}
                      {item.priceChange24hPct.toFixed(1)}%
                      <ArrowUpRight className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
