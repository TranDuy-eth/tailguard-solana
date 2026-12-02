import { NextRequest, NextResponse } from 'next/server';
import { fetchSolanaTokenInfo, fetchSolanaTokenWithPools } from '@/lib/coingecko';
import { evaluateTokenSafety, formatCompactUsd } from '@/lib/scoring';
import {
  buildSafetyMemoTransaction,
  fetchOnChainMintAuthority,
  isValidSolanaAddress
} from '@/lib/solana';

export const dynamic = 'force-dynamic';

const DEFAULT_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

const ACTION_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  'Access-Control-Expose-Headers': 'X-Action-Version, X-Blockchain-Ids',
  'X-Action-Version': '2.1.3',
  'X-Blockchain-Ids': 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
  'Content-Type': 'application/json'
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTION_HEADERS });
}

export async function GET(req: NextRequest) {
  try {
    const requestedMint = req.nextUrl.searchParams.get('mint')?.trim() || DEFAULT_MINT;
    const mint = isValidSolanaAddress(requestedMint) ? requestedMint : DEFAULT_MINT;

    const [tokenRes, infoRes, authority] = await Promise.all([
      fetchSolanaTokenWithPools(mint),
      fetchSolanaTokenInfo(mint),
      fetchOnChainMintAuthority(mint)
    ]);

    const evaluation = evaluateTokenSafety({
      token: tokenRes.data.attributes,
      topPools: tokenRes.included ?? [],
      info: infoRes?.data?.attributes ?? null,
      authority
    });

    const symbol = tokenRes.data.attributes.symbol || 'TOKEN';
    const origin = req.nextUrl.origin;
    const icon =
      infoRes?.data?.attributes?.image_url ||
      tokenRes.data.attributes.image_url ||
      `${origin}/icon.svg`;

    const authSummary = authority.freezeAuthority
      ? 'Freeze ACTIVE'
      : authority.mintAuthority
        ? 'Mint Active / Freeze Revoked'
        : 'Mint & Freeze Revoked';

    const payload = {
      type: 'action',
      icon,
      title: `TailGuard: ${symbol} — ${evaluation.score}/100 (${evaluation.verdictLabel})`,
      description: `${evaluation.plainLanguageSummary} | Liquidity: ${formatCompactUsd(
        evaluation.metrics.liquidityUsd
      )} | Pool Age: ${evaluation.metrics.poolAgeLabel} | Authorities: ${authSummary}.`,
      label: `Attest ${symbol} Safety On-Chain`,
      links: {
        actions: [
          {
            type: 'transaction',
            label: `Attest ${symbol} (${evaluation.score}/100) On-Chain`,
            href: `/api/actions/check?mint=${encodeURIComponent(mint)}`
          },
          {
            type: 'transaction',
            label: 'Check & Attest Custom Mint',
            href: `/api/actions/check?mint={mint}`,
            parameters: [
              {
                name: 'mint',
                label: 'Paste Solana Token Mint Address',
                required: true
              }
            ]
          }
        ]
      }
    };

    return NextResponse.json(payload, { headers: ACTION_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to evaluate Solana token';
    return NextResponse.json({ message }, { status: 400, headers: ACTION_HEADERS });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { account?: string };
    const account = body?.account?.trim();
    if (!account || !isValidSolanaAddress(account)) {
      return NextResponse.json(
        { message: 'Valid Solana account public key is required.' },
        { status: 400, headers: ACTION_HEADERS }
      );
    }

    const requestedMint = req.nextUrl.searchParams.get('mint')?.trim() || DEFAULT_MINT;
    if (!isValidSolanaAddress(requestedMint)) {
      return NextResponse.json(
        { message: 'Invalid Solana token mint address.' },
        { status: 400, headers: ACTION_HEADERS }
      );
    }

    const [tokenRes, infoRes, authority] = await Promise.all([
      fetchSolanaTokenWithPools(requestedMint),
      fetchSolanaTokenInfo(requestedMint),
      fetchOnChainMintAuthority(requestedMint)
    ]);

    const evaluation = evaluateTokenSafety({
      token: tokenRes.data.attributes,
      topPools: tokenRes.included ?? [],
      info: infoRes?.data?.attributes ?? null,
      authority
    });

    const symbol = tokenRes.data.attributes.symbol || 'TOKEN';
    const memoText = `TailGuard Check | ${symbol} (${requestedMint.slice(0, 8)}...) | Score: ${evaluation.score}/100 (${evaluation.verdict}) | Liq: ${formatCompactUsd(evaluation.metrics.liquidityUsd)} | Data: CoinGecko Onchain + Solana RPC`;

    const transaction = await buildSafetyMemoTransaction(account, memoText);

    return NextResponse.json(
      {
        type: 'transaction',
        transaction,
        message: `TailGuard verified ${symbol}: ${evaluation.score}/100 (${evaluation.verdictLabel}) via CoinGecko Onchain API & Solana RPC.`
      },
      { headers: ACTION_HEADERS }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to build attestation transaction';
    return NextResponse.json({ message }, { status: 500, headers: ACTION_HEADERS });
  }
}
