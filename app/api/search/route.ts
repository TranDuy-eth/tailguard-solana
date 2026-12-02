import { NextRequest, NextResponse } from 'next/server';
import {
  extractMintFromRelationshipId,
  fetchSolanaTokenWithPools,
  searchSolanaPools
} from '@/lib/coingecko';
import { formatPoolAge } from '@/lib/scoring';
import { isValidSolanaAddress } from '@/lib/solana';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  if (!q) {
    return NextResponse.json({ results: [] });
  }

  try {
    if (isValidSolanaAddress(q)) {
      const tokenRes = await fetchSolanaTokenWithPools(q);
      const attrs = tokenRes.data.attributes;
      const topPool = tokenRes.included?.[0]?.attributes;
      return NextResponse.json({
        results: [
          {
            mint: q,
            symbol: attrs.symbol,
            name: attrs.name,
            imageUrl: attrs.image_url,
            priceUsd: Number(attrs.price_usd || 0),
            liquidityUsd: Number(attrs.total_reserve_in_usd || topPool?.reserve_in_usd || 0),
            dex: tokenRes.included?.[0]?.relationships?.dex?.data?.id ?? 'solana',
            poolAgeLabel: formatPoolAge(topPool?.pool_created_at ?? null).label
          }
        ]
      });
    }

    const searchRes = await searchSolanaPools(q);
    const tokenInfoMap = new Map<string, { name?: string; symbol?: string; imageUrl?: string }>();
    for (const item of searchRes.included ?? []) {
      if (item.type === 'token') {
        const mint = extractMintFromRelationshipId(item.id);
        if (mint) {
          tokenInfoMap.set(mint, {
            name: typeof item.attributes?.name === 'string' ? item.attributes.name : undefined,
            symbol: typeof item.attributes?.symbol === 'string' ? item.attributes.symbol : undefined,
            imageUrl:
              typeof item.attributes?.image_url === 'string' ? item.attributes.image_url : undefined
          });
        }
      }
    }

    const seen = new Set<string>();
    const results = [];

    for (const pool of searchRes.data ?? []) {
      const mint = extractMintFromRelationshipId(pool.relationships?.base_token?.data?.id);
      if (!mint || seen.has(mint)) continue;
      seen.add(mint);

      const meta = tokenInfoMap.get(mint);
      const symbolFromPair = pool.attributes.name.split('/')[0]?.trim() || 'TOKEN';
      results.push({
        mint,
        symbol: meta?.symbol || symbolFromPair,
        name: meta?.name || pool.attributes.name,
        imageUrl: meta?.imageUrl || null,
        priceUsd: Number(pool.attributes.base_token_price_usd || 0),
        liquidityUsd: Number(pool.attributes.reserve_in_usd || 0),
        dex: pool.relationships?.dex?.data?.id ?? 'solana',
        poolAgeLabel: formatPoolAge(pool.attributes.pool_created_at ?? null).label
      });

      if (results.length >= 8) break;
    }

    return NextResponse.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Search failed';
    return NextResponse.json({ results: [], error: message }, { status: 200 });
  }
}
