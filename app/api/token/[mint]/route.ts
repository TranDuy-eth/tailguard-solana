import { NextRequest, NextResponse } from 'next/server';
import {
  fetchPoolOhlcv,
  fetchSolanaTokenInfo,
  fetchSolanaTokenWithPools,
  getActiveDataTier
} from '@/lib/coingecko';
import { evaluateTokenSafety, formatPoolAge } from '@/lib/scoring';
import { fetchOnChainMintAuthority, isValidSolanaAddress } from '@/lib/solana';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ mint: string }> }
) {
  try {
    const { mint } = await context.params;
    const cleanMint = mint.trim();

    if (!isValidSolanaAddress(cleanMint)) {
      return NextResponse.json(
        { error: 'Invalid Solana token mint address.' },
        { status: 400 }
      );
    }

    const [tokenRes, infoRes, authority] = await Promise.all([
      fetchSolanaTokenWithPools(cleanMint),
      fetchSolanaTokenInfo(cleanMint),
      fetchOnChainMintAuthority(cleanMint)
    ]);

    const tokenAttrs = tokenRes.data.attributes;
    const topPools = tokenRes.included ?? [];
    const primaryPoolAddress = topPools[0]?.attributes?.address;

    const ohlcv = primaryPoolAddress ? await fetchPoolOhlcv(primaryPoolAddress) : [];

    const evaluation = evaluateTokenSafety({
      token: tokenAttrs,
      topPools,
      info: infoRes?.data?.attributes ?? null,
      authority
    });

    const poolsSummary = topPools.slice(0, 5).map((pool) => {
      const a = pool.attributes;
      const age = formatPoolAge(a.pool_created_at ?? null);
      return {
        address: a.address,
        name: a.name,
        dex: pool.relationships?.dex?.data?.id ?? 'Solana DEX',
        liquidityUsd: Number(a.reserve_in_usd || 0),
        volume24hUsd: Number(a.volume_usd?.h24 || 0),
        priceChange24hPct: Number(a.price_change_percentage?.h24 || 0),
        poolAgeLabel: age.label
      };
    });

    return NextResponse.json({
      mint: cleanMint,
      token: {
        address: tokenAttrs.address || cleanMint,
        name: tokenAttrs.name,
        symbol: tokenAttrs.symbol,
        decimals: tokenAttrs.decimals,
        imageUrl: infoRes?.data?.attributes?.image_url || tokenAttrs.image_url,
        coingeckoCoinId: tokenAttrs.coingecko_coin_id,
        priceUsd: Number(tokenAttrs.price_usd || 0),
        fdvUsd: Number(tokenAttrs.fdv_usd || 0),
        marketCapUsd: Number(tokenAttrs.market_cap_usd || 0),
        websites: infoRes?.data?.attributes?.websites ?? [],
        twitterHandle: infoRes?.data?.attributes?.twitter_handle ?? null
      },
      authority,
      evaluation,
      pools: poolsSummary,
      ohlcv,
      dataTier: getActiveDataTier(),
      checkedAt: new Date().toISOString()
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to inspect token';
    const status = message.includes('404') ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
