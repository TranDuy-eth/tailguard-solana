import { NextResponse } from 'next/server';
import {
  extractMintFromRelationshipId,
  fetchTrendingSolanaPools,
  getActiveDataTier
} from '@/lib/coingecko';
import { formatPoolAge } from '@/lib/scoring';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const res = await fetchTrendingSolanaPools();
    const tokenImageMap = new Map<string, string>();
    const tokenSymbolMap = new Map<string, string>();

    for (const item of res.included ?? []) {
      if (item.type === 'token') {
        const mint = extractMintFromRelationshipId(item.id);
        const img = item.attributes?.image_url;
        const sym = item.attributes?.symbol;
        if (mint && typeof img === 'string') tokenImageMap.set(mint, img);
        if (mint && typeof sym === 'string') tokenSymbolMap.set(mint, sym);
      }
    }

    const seenMints = new Set<string>();
    const trending = [];

    for (const pool of res.data ?? []) {
      const a = pool.attributes;
      const baseMint = extractMintFromRelationshipId(
        pool.relationships?.base_token?.data?.id
      );
      if (!baseMint || seenMints.has(baseMint)) continue;
      // Skip wrapped SOL itself if it appears as base token
      if (baseMint === 'So11111111111111111111111111111111111111112') continue;

      seenMints.add(baseMint);

      const liquidityUsd = Number(a.reserve_in_usd || 0);
      const volume24hUsd = Number(a.volume_usd?.h24 || 0);
      const priceUsd = Number(a.base_token_price_usd || 0);
      const priceChange24hPct = Number(a.price_change_percentage?.h24 || 0);
      const age = formatPoolAge(a.pool_created_at ?? null);
      const h24 = a.transactions?.h24;
      const totalTx = (h24?.buys ?? 0) + (h24?.sells ?? 0);
      const sellPct = totalTx > 0 ? Math.round(((h24?.sells ?? 0) / totalTx) * 100) : 50;

      let quickRisk: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
      if (liquidityUsd < 20_000 || (age.days !== null && age.days < 1) || sellPct > 72) {
        quickRisk = 'HIGH';
      } else if (liquidityUsd < 150_000 || (age.days !== null && age.days < 14)) {
        quickRisk = 'MEDIUM';
      }

      const poolSymbol = a.name.split('/')[0]?.trim() || 'TOKEN';
      trending.push({
        mint: baseMint,
        poolAddress: a.address,
        pairName: a.name,
        symbol: tokenSymbolMap.get(baseMint) || poolSymbol,
        imageUrl: tokenImageMap.get(baseMint) || null,
        dex: pool.relationships?.dex?.data?.id ?? 'solana',
        priceUsd,
        priceChange24hPct,
        liquidityUsd,
        volume24hUsd,
        poolAgeLabel: age.label,
        quickRisk
      });

      if (trending.length >= 12) break;
    }

    return NextResponse.json({
      trending,
      dataTier: getActiveDataTier(),
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load trending pools';
    return NextResponse.json({ error: message, trending: [] }, { status: 500 });
  }
}
