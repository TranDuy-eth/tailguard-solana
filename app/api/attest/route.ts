import { NextRequest, NextResponse } from 'next/server';
import { buildSafetyMemoTransaction, isValidSolanaAddress } from '@/lib/solana';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      account?: string;
      mint?: string;
      symbol?: string;
      score?: number;
      verdict?: string;
    };

    const account = body.account?.trim();
    const mint = body.mint?.trim();
    if (!account || !isValidSolanaAddress(account)) {
      return NextResponse.json({ error: 'Invalid payer wallet address.' }, { status: 400 });
    }
    if (!mint || !isValidSolanaAddress(mint)) {
      return NextResponse.json({ error: 'Invalid token mint address.' }, { status: 400 });
    }

    const symbol = (body.symbol || 'TOKEN').slice(0, 16);
    const score = typeof body.score === 'number' ? Math.round(body.score) : 0;
    const verdict = (body.verdict || 'CHECKED').slice(0, 16);

    const memo = `TailGuard Pre-Swap Receipt | ${symbol} (${mint}) | Score: ${score}/100 | Verdict: ${verdict} | Checked: ${new Date().toISOString()}`;
    const transaction = await buildSafetyMemoTransaction(account, memo);

    return NextResponse.json({ transaction, memo });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create memo transaction';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
