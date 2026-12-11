'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
  Lock,
  Loader2,
  X
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Transaction } from '@solana/web3.js';
import { estimateSwapImpact, formatCompactUsd as formatCompact, type SwapImpactRiskTier } from '@/lib/scoring';
import type { TokenSafetyReport } from '@/lib/types';

function formatUsdPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '$0.00';
  if (price >= 1) return `$${price.toLocaleString(undefined, { maximumFractionDigits: 4 })}`;
  if (price >= 0.0001) return `$${price.toFixed(6)}`;
  return `$${price.toExponential(3)}`;
}

const tradeSizePresets = [
  { amount: 100, label: '$100' },
  { amount: 500, label: '$500' },
  { amount: 2_500, label: '$2,500' },
  { amount: 10_000, label: '$10,000' }
];

const impactTierClasses: Record<SwapImpactRiskTier, string> = {
  LOW: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  MODERATE: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  HIGH: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
  EXTREME: 'border-rose-500/40 bg-rose-500/10 text-rose-300'
};

function formatImpactPct(value: number): string {
  if (value > 1_000) return '>1,000%';
  if (value > 0 && value < 0.01) return '<0.01%';
  return `${value.toFixed(2)}%`;
}

interface SafetyReportViewProps {
  report: TokenSafetyReport;
  onOpenBlink: (mint: string) => void;
}

export function SafetyReportView({ report, onOpenBlink }: SafetyReportViewProps) {
  const { token, authority, evaluation, pools, ohlcv } = report;
  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();

  const [copiedMint, setCopiedMint] = useState(false);
  const [copiedBlink, setCopiedBlink] = useState(false);
  const [verdictCopyStatus, setVerdictCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [verdictLink, setVerdictLink] = useState('');
  const [tradeAmount, setTradeAmount] = useState('100');
  const [showRiskModal, setShowRiskModal] = useState(false);
  const [attesting, setAttesting] = useState(false);
  const [attestTx, setAttestTx] = useState<string | null>(null);
  const [attestError, setAttestError] = useState<string | null>(null);

  const isSafe = evaluation.verdict === 'SAFE';
  const isCaution = evaluation.verdict === 'CAUTION';

  const ringColor = isSafe ? '#10B981' : isCaution ? '#F59E0B' : '#F43F5E';
  const badgeClasses = isSafe
    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
    : isCaution
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
      : 'bg-rose-500/15 text-rose-300 border-rose-500/40';

  const jupiterUrl = `https://jup.ag/swap/SOL-${encodeURIComponent(report.mint)}`;
  const tradeUsd = Number(tradeAmount);
  const hasTradeAmount = Number.isFinite(tradeUsd) && tradeUsd > 0;
  const { liquidityUsd, topPoolLiquidityUsd } = evaluation.metrics;
  const hasTopPoolDepth = Number.isFinite(topPoolLiquidityUsd) && topPoolLiquidityUsd > 0;
  const depthUsd = hasTopPoolDepth ? topPoolLiquidityUsd : liquidityUsd;
  const hasPoolDepth = Number.isFinite(depthUsd) && depthUsd > 0;
  const impact = estimateSwapImpact({ tradeUsd, poolLiquidityUsd: liquidityUsd, topPoolLiquidityUsd });

  const handleCopyVerdict = async () => {
    const url = new URL('/', window.location.origin);
    url.searchParams.set('mint', report.mint);
    setVerdictLink(url.href);
    try {
      await navigator.clipboard.writeText(url.href);
      setVerdictCopyStatus('copied');
    } catch {
      setVerdictCopyStatus('failed');
    }
  };

  const handleCopyMint = async () => {
    await navigator.clipboard.writeText(report.mint);
    setCopiedMint(true);
    setTimeout(() => setCopiedMint(false), 1800);
  };

  const handleCopyBlink = async () => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const actionUrl = `${origin}/api/actions/check?mint=${encodeURIComponent(report.mint)}`;
    const dialUrl = `https://dial.to/?action=solana-action:${encodeURIComponent(actionUrl)}`;
    await navigator.clipboard.writeText(dialUrl);
    setCopiedBlink(true);
    setTimeout(() => setCopiedBlink(false), 2000);
  };

  const handleAttestOnChain = async () => {
    setAttestError(null);
    setAttestTx(null);
    if (!publicKey) {
      setAttestError('Connect Phantom or Solflare at the top right to sign a Memo receipt.');
      return;
    }

    setAttesting(true);
    try {
      const res = await fetch('/api/attest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account: publicKey.toBase58(),
          mint: report.mint,
          symbol: token.symbol,
          score: evaluation.score,
          verdict: evaluation.verdict
        })
      });
      const data = (await res.json()) as { transaction?: string; error?: string };
      if (!res.ok || !data.transaction) {
        throw new Error(data.error || 'Failed to build Memo transaction');
      }

      const raw = Uint8Array.from(atob(data.transaction), (c) => c.charCodeAt(0));
      const tx = Transaction.from(raw);
      const signature = await sendTransaction(tx, connection);
      setAttestTx(signature);
    } catch (err) {
      setAttestError(err instanceof Error ? err.message : 'Transaction cancelled');
    } finally {
      setAttesting(false);
    }
  };

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (evaluation.score / 100) * circumference;

  const buys24h = evaluation.metrics.buys24h;
  const sells24h = evaluation.metrics.sells24h;
  const total24h = buys24h + sells24h;
  const buyPct24h = total24h > 0 ? Math.round((buys24h / total24h) * 100) : 50;
  const sellPct24h = 100 - buyPct24h;

  const hasHoldersDist =
    evaluation.metrics.top10HoldersPct !== null &&
    evaluation.metrics.holdersRestPct !== null;

  return (
    <div className="space-y-6">
      {/* Hero Verdict Card */}
      <div className="rounded-2xl border border-slate-800 bg-[#0F1623] p-5 sm:p-7 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Token Identity + Score Gauge */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            {/* Circular Gauge */}
            <div className="relative w-32 h-32 shrink-0 mx-auto sm:mx-0">
              <svg className="w-32 h-32 -rotate-90" viewBox="0 0 128 128">
                <circle
                  cx="64"
                  cy="64"
                  r={radius}
                  fill="none"
                  stroke="#1E293B"
                  strokeWidth="10"
                />
                <circle
                  cx="64"
                  cy="64"
                  r={radius}
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-extrabold text-white leading-none">
                  {evaluation.score}
                </span>
                <span className="text-[11px] font-medium text-slate-400 mt-1">/ 100</span>
              </div>
            </div>

            <div className="space-y-2.5 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                {token.imageUrl ? (
                  <img
                    src={token.imageUrl}
                    alt={token.symbol}
                    className="w-9 h-9 rounded-full bg-slate-800 object-cover border border-slate-700"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300">
                    {token.symbol.slice(0, 2)}
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
                    <h2 className="text-xl sm:text-2xl font-bold text-white">
                      {token.name}
                    </h2>
                    <span className="text-sm font-semibold text-slate-400">
                      ${token.symbol}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${badgeClasses}`}
                    >
                      {isSafe ? (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      ) : isCaution ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      )}
                      {evaluation.verdictLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-center sm:justify-start gap-2 mt-1">
                    <span className="text-xs font-mono text-slate-400">
                      {report.mint.slice(0, 6)}...{report.mint.slice(-6)}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyMint}
                      className="text-slate-400 hover:text-white transition"
                      title="Copy mint address"
                    >
                      {copiedMint ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <a
                      href={`https://solscan.io/token/${report.mint}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-slate-400 hover:text-emerald-300 inline-flex items-center gap-0.5"
                    >
                      Solscan <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Price & Key Figures */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 pt-1">
                <div>
                  <div className="text-[11px] text-slate-500 uppercase">Price</div>
                  <div className="text-base font-bold text-white">
                    {formatUsdPrice(evaluation.metrics.priceUsd)}
                    <span
                      className={`ml-2 text-xs font-semibold ${
                        evaluation.metrics.priceChange24hPct >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {evaluation.metrics.priceChange24hPct >= 0 ? '+' : ''}
                      {evaluation.metrics.priceChange24hPct.toFixed(2)}% (24h)
                    </span>
                  </div>
                </div>
                <div className="h-8 w-px bg-slate-800 hidden sm:block" />
                <div>
                  <div className="text-[11px] text-slate-500 uppercase">Liquidity</div>
                  <div className="text-base font-bold text-white">
                    {formatCompact(evaluation.metrics.liquidityUsd)}
                  </div>
                </div>
                <div className="h-8 w-px bg-slate-800 hidden sm:block" />
                <div>
                  <div className="text-[11px] text-slate-500 uppercase">24h Volume</div>
                  <div className="text-base font-bold text-white">
                    {formatCompact(evaluation.metrics.volume24hUsd)}
                  </div>
                </div>
                <div className="h-8 w-px bg-slate-800 hidden sm:block" />
                <div>
                  <div className="text-[11px] text-slate-500 uppercase">Market Cap / FDV</div>
                  <div className="text-base font-bold text-white">
                    {formatCompact(token.marketCapUsd || token.fdvUsd)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyVerdict}
              className="rounded-xl bg-slate-800/90 hover:bg-slate-700/80 border border-slate-700 text-slate-100 text-sm font-semibold px-4 py-2.5 transition flex items-center justify-center gap-2"
            >
              {verdictCopyStatus === 'copied' ? (
                <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
              {verdictCopyStatus === 'copied' ? 'Verdict Link Copied' : 'Copy Shareable Verdict Link'}
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAttestOnChain}
                disabled={attesting}
                className="flex-1 rounded-xl bg-slate-800/90 hover:bg-slate-700/80 border border-slate-700 text-slate-200 text-xs font-semibold px-3 py-2 transition flex items-center justify-center gap-1.5"
              >
                {attesting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>Attest On-Chain</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenBlink(report.mint)}
                className="rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/40 text-purple-200 text-xs font-semibold px-3 py-2 transition flex items-center justify-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Blink</span>
              </button>

              <button
                type="button"
                onClick={handleCopyBlink}
                title="Copy Solana Blink share URL"
                className="rounded-xl bg-slate-800/90 hover:bg-slate-700/80 border border-slate-700 text-slate-300 text-xs font-semibold px-3 py-2 transition flex items-center justify-center"
              >
                {copiedBlink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div role="status" className="sr-only">
          {verdictCopyStatus === 'copied' && 'Verdict link copied to clipboard.'}
          {verdictCopyStatus === 'failed' && 'Copy the verdict link manually.'}
        </div>
        {verdictCopyStatus === 'failed' && (
          <label className="mt-4 block space-y-1.5 text-xs text-slate-300">
            <span>Copy the verdict link manually</span>
            <input
              readOnly
              value={verdictLink}
              onFocus={(event) => event.currentTarget.select()}
              className="block w-full rounded-lg border border-slate-700 bg-[#070B12] px-3 py-2 font-mono text-slate-100"
            />
          </label>
        )}

        {/* Plain Language Verdict Box */}
        <div
          className={`mt-5 rounded-xl p-4 border ${
            isSafe
              ? 'bg-emerald-500/5 border-emerald-500/25'
              : isCaution
                ? 'bg-amber-500/5 border-amber-500/25'
                : 'bg-rose-500/10 border-rose-500/35'
          }`}
        >
          <div className="flex items-start gap-3">
            <Sparkles
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                isSafe ? 'text-emerald-400' : isCaution ? 'text-amber-400' : 'text-rose-400'
              }`}
            />
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Plain-Language Pre-Swap Verdict
              </div>
              <p className="text-sm sm:text-base text-slate-100 leading-relaxed">
                {evaluation.plainLanguageSummary}
              </p>
            </div>
          </div>
        </div>

        <section aria-labelledby="swap-impact-title" className="mt-5 rounded-xl border border-slate-700 bg-[#0B111D] p-4 sm:p-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <h3 id="swap-impact-title" className="text-lg font-bold text-white">How much are you swapping?</h3>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {tradeSizePresets.map(({ amount, label }) => (
                  <button
                    key={amount}
                    type="button"
                    aria-pressed={tradeUsd === amount}
                    onClick={() => setTradeAmount(String(amount))}
                    className={`rounded-lg border px-2 py-2 text-sm font-semibold transition ${
                      tradeUsd === amount
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="mt-4 block space-y-1.5 text-xs font-medium text-slate-300">
                <span>Custom amount (USD)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={tradeAmount}
                  onChange={(event) => setTradeAmount(event.currentTarget.value)}
                  className="block w-full rounded-lg border border-slate-700 bg-[#070B12] px-3 py-2 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"
                />
              </label>
            </div>
            <div aria-live="polite" className="rounded-lg border border-slate-800 bg-[#0F1623] p-4">
              <dl className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs text-slate-400">Est. price impact</dt>
                  <dd className="mt-1 text-xl font-bold tabular-nums text-white">
                    {hasTradeAmount && hasPoolDepth ? formatImpactPct(impact.estimatedSlippagePct) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Share of pool depth</dt>
                  <dd className="mt-1 text-xl font-bold tabular-nums text-white">
                    {hasTradeAmount && hasPoolDepth ? formatImpactPct(impact.poolSharePct) : '—'}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                {hasTradeAmount && (
                  <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${impactTierClasses[impact.riskTier]}`}>
                    {impact.riskTier} size risk
                  </span>
                )}
                {hasPoolDepth && (
                  <span className="text-xs text-slate-400">
                    {formatCompact(depthUsd)} {hasTopPoolDepth ? 'top pool depth' : 'total pool depth'}
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-200">{impact.recommendation}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-400">Jupiter’s live quote accounts for routing and fees.</p>
            {evaluation.verdict === 'HIGH_RISK' ? (
              <button
                type="button"
                data-jupiter-guardrail="true"
                onClick={() => setShowRiskModal(true)}
                className="rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-200 font-semibold text-sm px-4 py-2.5 transition flex items-center justify-center gap-2"
              >
                <ShieldAlert className="w-4 h-4" />
                Swap Blocked — Review Risks
              </button>
            ) : (
              <a
                href={jupiterUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm px-4 py-2.5 transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/15"
              >
                Open Jupiter
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        </section>

        {/* Optional Memo Attestation feedback */}
        {(attestTx || attestError) && (
          <div className="mt-3 text-xs rounded-lg px-3 py-2 border border-slate-700 bg-slate-900/70">
            {attestTx ? (
              <span className="text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Safety receipt attested on Solana!{' '}
                <a
                  href={`https://solscan.io/tx/${attestTx}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-mono"
                >
                  View Tx
                </a>
              </span>
            ) : (
              <span className="text-amber-300">{attestError}</span>
            )}
          </div>
        )}
      </div>

      {/* 6 Plain-Language Safety Checks Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {evaluation.checks.map((check) => {
          const borderAccent =
            check.status === 'safe'
              ? 'border-emerald-500/25 hover:border-emerald-500/45'
              : check.status === 'caution'
                ? 'border-amber-500/30 hover:border-amber-500/50'
                : check.status === 'danger'
                  ? 'border-rose-500/40 hover:border-rose-500/60'
                  : 'border-slate-800';

          const statusDot =
            check.status === 'safe'
              ? 'bg-emerald-400'
              : check.status === 'caution'
                ? 'bg-amber-400'
                : check.status === 'danger'
                  ? 'bg-rose-400'
                  : 'bg-slate-400';

          const metricBadge =
            check.status === 'safe'
              ? 'text-emerald-300 bg-emerald-500/10'
              : check.status === 'caution'
                ? 'text-amber-300 bg-amber-500/10'
                : check.status === 'danger'
                  ? 'text-rose-300 bg-rose-500/15'
                  : 'text-slate-300 bg-slate-800';

          return (
            <div
              key={check.id}
              className={`rounded-2xl border bg-[#0F1623] p-5 transition flex flex-col justify-between gap-3 ${borderAccent}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${statusDot}`} />
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {check.label}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 border border-slate-800 rounded px-1.5 py-0.5">
                    {check.source}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mb-1">{check.headline}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {check.explanation}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${metricBadge}`}>
                  {check.metric}
                </span>
                {check.id === 'authority' && authority.verified && (
                  <span className="text-[11px] font-mono text-slate-500">
                    {authority.program}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Visual Breakdown Row: 24h OHLCV Price Chart + Order Flow & Holder Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 24h Price Chart */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-[#0F1623] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white">24-Hour Price Action (USD)</h3>
              <p className="text-xs text-slate-400">
                Hourly OHLCV from primary Solana DEX pool via CoinGecko
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {pools[0]?.name || `${token.symbol} / SOL`}
            </span>
          </div>

          {ohlcv.length > 1 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={ohlcv}>
                  <defs>
                    <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={ringColor} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={ringColor} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="timeLabel"
                    stroke="#475569"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={['auto', 'auto']}
                    stroke="#475569"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={68}
                    tickFormatter={(v: number) => formatUsdPrice(v)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#070B12',
                      borderColor: '#334155',
                      borderRadius: '0.75rem',
                      fontSize: '12px'
                    }}
                    formatter={(value: number) => [formatUsdPrice(value), 'Price']}
                  />
                  <Area
                    type="monotone"
                    dataKey="close"
                    stroke={ringColor}
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#priceGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-sm text-slate-500">
              Hourly OHLCV candles not yet available for this pool.
            </div>
          )}
        </div>

        {/* Visual Pressure & Holder Distribution Panel */}
        <div className="rounded-2xl border border-slate-800 bg-[#0F1623] p-5 flex flex-col justify-between gap-5">
          {/* Buy vs Sell Bar */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">24h Buy vs Sell Pressure</h3>
              <span className="text-xs text-slate-400">
                {evaluation.metrics.uniqueTraders24h.toLocaleString()} traders
              </span>
            </div>
            <div className="h-3 w-full rounded-full overflow-hidden bg-slate-800 flex">
              <div
                className="bg-emerald-500 h-full transition-all"
                style={{ width: `${buyPct24h}%` }}
              />
              <div
                className="bg-rose-500 h-full transition-all"
                style={{ width: `${sellPct24h}%` }}
              />
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-emerald-400 font-semibold">
                {buyPct24h}% Buys ({buys24h.toLocaleString()})
              </span>
              <span className="text-rose-400 font-semibold">
                {sellPct24h}% Sells ({sells24h.toLocaleString()})
              </span>
            </div>
          </div>

          {/* Holder Breakdown Bar */}
          <div className="space-y-2.5 pt-4 border-t border-slate-800/80">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Holder Distribution</h3>
              <span className="text-xs text-slate-400">
                {evaluation.metrics.holdersCount
                  ? `${evaluation.metrics.holdersCount.toLocaleString()} wallets`
                  : 'N/A'}
              </span>
            </div>

            {hasHoldersDist ? (
              <>
                <div className="h-3 w-full rounded-full overflow-hidden bg-slate-800 flex">
                  <div
                    className="bg-amber-400 h-full"
                    style={{ width: `${evaluation.metrics.top10HoldersPct}%` }}
                    title={`Top 10: ${evaluation.metrics.top10HoldersPct?.toFixed(1)}%`}
                  />
                  <div
                    className="bg-sky-400 h-full"
                    style={{ width: `${evaluation.metrics.holders11to20Pct ?? 0}%` }}
                    title={`11-20: ${evaluation.metrics.holders11to20Pct?.toFixed(1)}%`}
                  />
                  <div
                    className="bg-indigo-400 h-full"
                    style={{ width: `${evaluation.metrics.holders21to40Pct ?? 0}%` }}
                    title={`21-40: ${evaluation.metrics.holders21to40Pct?.toFixed(1)}%`}
                  />
                  <div
                    className="bg-emerald-400 h-full"
                    style={{ width: `${evaluation.metrics.holdersRestPct ?? 0}%` }}
                    title={`Rest: ${evaluation.metrics.holdersRestPct?.toFixed(1)}%`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    Top 10: {evaluation.metrics.top10HoldersPct?.toFixed(1)}%
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-sky-400" />
                    11–20: {evaluation.metrics.holders11to20Pct?.toFixed(1)}%
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-400" />
                    21–40: {evaluation.metrics.holders21to40Pct?.toFixed(1)}%
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    Rest: {evaluation.metrics.holdersRestPct?.toFixed(1)}%
                  </span>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Detailed holder concentration buckets are not yet indexed for this mint.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Top Solana Pools Table */}
      {pools.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-[#0F1623] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Top Solana Liquidity Pools</h3>
            <span className="text-xs text-slate-400">Live DEX reserves via CoinGecko</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#0B101B] text-slate-400 uppercase text-[11px]">
                <tr>
                  <th className="px-5 py-3">Pool Pair</th>
                  <th className="px-4 py-3">DEX</th>
                  <th className="px-4 py-3">Liquidity</th>
                  <th className="px-4 py-3">24h Volume</th>
                  <th className="px-4 py-3">24h Change</th>
                  <th className="px-4 py-3">Pool Age</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {pools.map((pool) => (
                  <tr key={pool.address} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3 font-semibold text-white">{pool.name}</td>
                    <td className="px-4 py-3 text-slate-300 capitalize">{pool.dex}</td>
                    <td className="px-4 py-3 text-slate-200 font-medium">
                      {formatCompact(pool.liquidityUsd)}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {formatCompact(pool.volume24hUsd)}
                    </td>
                    <td
                      className={`px-4 py-3 font-semibold ${
                        pool.priceChange24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {pool.priceChange24hPct >= 0 ? '+' : ''}
                      {pool.priceChange24hPct.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-slate-400">{pool.poolAgeLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* High-Risk Swap Guardrail Modal */}
      {showRiskModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl border border-rose-500/40 bg-[#0F1623] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-rose-400">
                <ShieldAlert className="w-6 h-6" />
                <h3 className="text-lg font-bold text-white">High Risk Warning</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRiskModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              TailGuard flagged <strong className="text-white">{token.symbol}</strong> with a
              safety score of <strong className="text-rose-400">{evaluation.score}/100</strong>.
            </p>
            <ul className="space-y-1.5 text-xs text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3">
              {evaluation.riskFlags.map((flag, i) => (
                <li key={i}>• {flag}</li>
              ))}
            </ul>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowRiskModal(false)}
                className="rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold px-4 py-2"
              >
                Stay Safe (Cancel)
              </button>
              <a
                href={jupiterUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setShowRiskModal(false)}
                className="rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold px-4 py-2 inline-flex items-center gap-1.5"
              >
                Proceed Anyway <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
