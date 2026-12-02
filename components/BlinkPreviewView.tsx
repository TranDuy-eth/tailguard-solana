'use client';

import React, { useEffect, useState } from 'react';
import { Check, Code2, Copy, ExternalLink, Loader2, ShieldCheck, Zap } from 'lucide-react';

interface ActionGetResponse {
  type: string;
  icon: string;
  title: string;
  description: string;
  label: string;
  links?: {
    actions?: Array<{
      type: string;
      label: string;
      href: string;
      parameters?: Array<{ name: string; label: string; required?: boolean }>;
    }>;
  };
}

interface BlinkPreviewViewProps {
  mint: string;
  onChangeMint: (mint: string) => void;
}

export function BlinkPreviewView({ mint, onChangeMint }: BlinkPreviewViewProps) {
  const [actionData, setActionData] = useState<ActionGetResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [customMintInput, setCustomMintInput] = useState('');

  useEffect(() => {
    let active = true;
    const loadBlink = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/actions/check?mint=${encodeURIComponent(mint)}`);
        const data = (await res.json()) as ActionGetResponse;
        if (active) setActionData(data);
      } catch {
        if (active) setActionData(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadBlink();
    return () => {
      active = false;
    };
  }, [mint]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const actionApiUrl = `${origin}/api/actions/check?mint=${encodeURIComponent(mint)}`;
  const dialUrl = `https://dial.to/?action=solana-action:${encodeURIComponent(actionApiUrl)}`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(dialUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-[#0F1623] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Zap className="w-5 h-5 text-purple-400" />
            Solana Actions v2 / Blink Unfurler
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Share any TailGuard safety check on X (Twitter) or Dialect. Wallets unfurl{' '}
            <code className="text-purple-300 font-mono">/api/actions/check</code> into an interactive card where users can check any token or sign an on-chain Memo receipt.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-xs font-semibold text-slate-200 px-3.5 py-2 inline-flex items-center gap-1.5"
          >
            <Code2 className="w-4 h-4 text-purple-400" />
            {showJson ? 'Hide Actions JSON' : 'Inspect Actions JSON'}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-xl bg-purple-500 hover:bg-purple-400 text-white text-xs font-semibold px-3.5 py-2 inline-flex items-center gap-1.5"
          >
            {copiedUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedUrl ? 'Copied Blink URL' : 'Copy Blink URL'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Rendered Dialect / X Blink Card Mock */}
        <div className="rounded-2xl border border-slate-800 bg-[#0B101B] p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
              <ShieldCheck className="w-4 h-4" />
              Live Blink Preview (X-Action-Version: 2.1.3)
            </span>
            <a
              href="/actions.json"
              target="_blank"
              rel="noreferrer"
              className="hover:text-white inline-flex items-center gap-1 font-mono"
            >
              /actions.json <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {loading || !actionData ? (
            <div className="h-80 rounded-2xl border border-slate-800 bg-[#0F1623] flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-700/80 bg-[#0F1623] overflow-hidden shadow-2xl">
              <div className="bg-gradient-to-br from-slate-900 via-[#0F1623] to-purple-950/30 p-6 flex items-center justify-center border-b border-slate-800">
                <img
                  src={actionData.icon}
                  alt={actionData.title}
                  className="w-24 h-24 rounded-2xl object-cover shadow-xl border border-slate-700/80"
                />
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <div className="text-[11px] font-mono text-purple-300 mb-1">
                    {origin.replace(/^https?:\/\//, '')} · Solana Action
                  </div>
                  <h3 className="text-lg font-bold text-white leading-snug">
                    {actionData.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
                    {actionData.description}
                  </p>
                </div>

                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm py-2.5 transition"
                  >
                    {actionData.links?.actions?.[0]?.label || actionData.label}
                  </button>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (customMintInput.trim()) {
                        onChangeMint(customMintInput.trim());
                        setCustomMintInput('');
                      }
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={customMintInput}
                      onChange={(e) => setCustomMintInput(e.target.value)}
                      placeholder="Paste another Solana mint inside Blink..."
                      className="flex-1 rounded-xl bg-[#070B12] border border-slate-700 px-3 py-2 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-purple-400"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-500/40 text-purple-200 text-xs font-semibold px-3.5 py-2"
                    >
                      Check Mint
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Technical Metadata / Raw JSON Inspector */}
        <div className="rounded-2xl border border-slate-800 bg-[#0F1623] p-5 space-y-4">
          <h3 className="text-sm font-bold text-white">How TailGuard Blinks Work</h3>
          <ol className="space-y-3 text-xs sm:text-sm text-slate-300 list-decimal list-inside">
            <li>
              <strong className="text-white">Discovery Manifest:</strong>{' '}
              <code className="font-mono text-emerald-300">/actions.json</code> exposes CORS-enabled routing rules for Solana wallets and Dialect.
            </li>
            <li>
              <strong className="text-white">Real-Time GET Inspection:</strong>{' '}
              Wallets query <code className="font-mono text-purple-300">GET /api/actions/check?mint=...</code> to fetch live CoinGecko Onchain liquidity + Solana RPC Mint/Freeze status.
            </li>
            <li>
              <strong className="text-white">On-Chain Memo Receipt (POST):</strong>{' '}
              Submitting the Blink builds an unsigned Solana Memo Program transaction with the timestamped safety verdict for the user&apos;s wallet to sign.
            </li>
          </ol>

          <div className="rounded-xl bg-[#070B12] border border-slate-800 p-3 text-xs font-mono text-slate-300 break-all">
            <div className="text-[10px] uppercase text-slate-500 mb-1">Shareable Dialect Blink Link</div>
            {dialUrl}
          </div>

          {showJson && actionData && (
            <pre className="rounded-xl bg-[#070B12] border border-slate-800 p-4 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-72">
              {JSON.stringify(actionData, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </section>
  );
}
