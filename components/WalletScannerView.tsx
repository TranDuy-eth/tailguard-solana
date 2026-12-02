'use client';

import React, { useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, Wallet, ArrowRight } from 'lucide-react';
import type { WalletScanReport } from '@/lib/types';

// Real active public Solana trader wallet for instant 1-click testing
const SAMPLE_PUBLIC_WALLET = 'FkaLnX17cXZGyeu3kZGdHCNdFMJJzBrPPYVvd18B3MZp';

interface WalletScannerViewProps {
  onInspectToken: (mint: string) => void;
}

export function WalletScannerView({ onInspectToken }: WalletScannerViewProps) {
  const { publicKey } = useWallet();
  const [addressInput, setAddressInput] = useState(SAMPLE_PUBLIC_WALLET);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<WalletScanReport | null>(null);

  const scanWallet = async (target: string) => {
    const clean = target.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(clean)}`);
      const data = (await res.json()) as WalletScanReport & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Unable to scan wallet');
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet scan failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (publicKey) {
      const addr = publicKey.toBase58();
      setAddressInput(addr);
      scanWallet(addr);
    } else if (!report) {
      scanWallet(SAMPLE_PUBLIC_WALLET);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicKey]);

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-slate-800 bg-[#0F1623] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Wallet className="w-5 h-5 text-emerald-400" />
              Solana Wallet Risk X-Ray
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Scans any Solana wallet&apos;s SPL &amp; Token-2022 holdings via RPC and enriches every token in one batched CoinGecko Onchain query.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setAddressInput(SAMPLE_PUBLIC_WALLET);
              scanWallet(SAMPLE_PUBLIC_WALLET);
            }}
            className="text-xs font-semibold rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-3 py-1.5 text-slate-200 shrink-0"
          >
            Load Sample Public Wallet
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            scanWallet(addressInput);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Paste any Solana wallet public address..."
            className="flex-1 rounded-xl bg-[#070B12] border border-slate-700/80 px-4 py-3 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
          />
          <button
            type="submit"
            disabled={loading || !addressInput.trim()}
            className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm px-5 py-3 transition flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{loading ? 'Scanning...' : 'Scan Wallet'}</span>
          </button>
        </form>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>

      {report && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-800 bg-[#0F1623] p-4">
              <div className="text-xs text-slate-400">Wallet Health Score</div>
              <div
                className={`text-2xl font-extrabold mt-1 ${
                  report.healthScore >= 75
                    ? 'text-emerald-400'
                    : report.healthScore >= 50
                      ? 'text-amber-400'
                      : 'text-rose-400'
                }`}
              >
                {report.healthScore} / 100
              </div>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-[#0F1623] p-4">
              <div className="text-xs text-slate-400">SOL Balance</div>
              <div className="text-2xl font-extrabold text-white mt-1">
                {report.solBalance.toFixed(3)} SOL
              </div>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-[#0F1623] p-4">
              <div className="text-xs text-slate-400">Tracked Token Value</div>
              <div className="text-2xl font-extrabold text-white mt-1">
                ${report.totalTrackedUsd >= 1000
                  ? `${(report.totalTrackedUsd / 1000).toFixed(1)}K`
                  : report.totalTrackedUsd.toFixed(2)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-[#0F1623] p-4">
              <div className="text-xs text-slate-400">Flagged Positions</div>
              <div className="text-2xl font-extrabold text-white mt-1">
                <span className="text-rose-400">{report.riskyCount} High</span>
                <span className="text-slate-500 text-base font-normal"> · </span>
                <span className="text-amber-400 text-lg">{report.cautionCount} Caution</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0F1623] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Scanned Token Holdings ({report.scannedCount} of {report.totalTokenAccounts} accounts)
              </h3>
              <span className="text-xs text-slate-400">{report.dataTier}</span>
            </div>

            {report.tokens.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No non-zero SPL token balances found in this wallet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#0B101B] text-slate-400 uppercase text-[11px]">
                    <tr>
                      <th className="px-5 py-3">Token</th>
                      <th className="px-4 py-3">Balance</th>
                      <th className="px-4 py-3">Est. Value</th>
                      <th className="px-4 py-3">Liquidity</th>
                      <th className="px-4 py-3">Safety</th>
                      <th className="px-4 py-3 text-right">Audit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {report.tokens.map((item) => (
                      <tr key={item.mint} className="hover:bg-slate-800/30">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.symbol}
                                className="w-7 h-7 rounded-full bg-slate-800 object-cover"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-300">
                                {item.symbol.slice(0, 2)}
                              </div>
                            )}
                            <div>
                              <div className="font-semibold text-white">{item.symbol}</div>
                              <div className="text-[11px] font-mono text-slate-500">
                                {item.mint.slice(0, 5)}...{item.mint.slice(-4)}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-200 font-mono text-xs">
                          {item.uiAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3 text-slate-200 font-medium">
                          {item.valueUsd > 0
                            ? `$${item.valueUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {item.liquidityUsd > 0
                            ? `$${Math.round(item.liquidityUsd).toLocaleString()}`
                            : 'Thin / None'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                              item.riskLevel === 'SAFE'
                                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                                : item.riskLevel === 'CAUTION'
                                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                  : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                            }`}
                          >
                            {item.riskLevel === 'SAFE' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : item.riskLevel === 'CAUTION' ? (
                              <AlertTriangle className="w-3 h-3" />
                            ) : (
                              <ShieldAlert className="w-3 h-3" />
                            )}
                            {item.riskLevel}
                          </span>
                          {item.flags.length > 0 && (
                            <div className="text-[11px] text-slate-400 mt-1">
                              {item.flags[0]}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onInspectToken(item.mint)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-200 text-xs font-semibold px-3 py-1.5 transition"
                          >
                            Full Check <ArrowRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
