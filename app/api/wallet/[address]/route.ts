import { NextRequest, NextResponse } from 'next/server';
import { fetchMultiSolanaTokens, getActiveDataTier } from '@/lib/coingecko';
import {
  fetchOnChainMintAuthority,
  fetchWalletHoldings,
  isValidSolanaAddress
} from '@/lib/solana';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await context.params;
    const cleanAddress = address.trim();

    if (!isValidSolanaAddress(cleanAddress)) {
      return NextResponse.json({ error: 'Invalid Solana wallet address.' }, { status: 400 });
    }

    const holdings = await fetchWalletHoldings(cleanAddress);
    const mints = holdings.tokens.map((t) => t.mint);

    // Enrich up to 20 SPL tokens in ONE batched CoinGecko call, plus on-chain authority checks for top 8
    const [cgTokens, authorities] = await Promise.all([
      fetchMultiSolanaTokens(mints),
      Promise.all(
        mints.slice(0, 8).map(async (mint) => ({
          mint,
          auth: await fetchOnChainMintAuthority(mint)
        }))
      )
    ]);

    const cgMap = new Map(cgTokens.map((t) => [t.attributes.address || t.id.replace('solana_', ''), t.attributes]));
    const authMap = new Map(authorities.map((a) => [a.mint, a.auth]));

    let totalTrackedUsd = 0;
    let riskyCount = 0;
    let cautionCount = 0;
    let penalty = 0;

    const enrichedTokens = holdings.tokens.map((holding) => {
      const cg = cgMap.get(holding.mint);
      const auth = authMap.get(holding.mint);

      const priceUsd = Number(cg?.price_usd || 0);
      const liquidityUsd = Number(cg?.total_reserve_in_usd || 0);
      const valueUsd = priceUsd * holding.uiAmount;
      if (Number.isFinite(valueUsd)) totalTrackedUsd += valueUsd;

      let riskLevel: 'SAFE' | 'CAUTION' | 'HIGH_RISK' = 'SAFE';
      const flags: string[] = [];

      if (auth?.verified) {
        if (auth.freezeAuthority || auth.hasPermanentDelegate) {
          riskLevel = 'HIGH_RISK';
          flags.push('Active Freeze/Delegate Authority');
        } else if (auth.mintAuthority) {
          riskLevel = 'CAUTION';
          flags.push('Mint Authority Active');
        }
      }

      if (!cg) {
        if (riskLevel === 'SAFE') riskLevel = 'CAUTION';
        flags.push('Unindexed / No Active Liquidity');
      } else if (liquidityUsd < 10_000) {
        riskLevel = 'HIGH_RISK';
        flags.push('Critically Thin Liquidity (<$10K)');
      } else if (liquidityUsd < 50_000 && riskLevel === 'SAFE') {
        riskLevel = 'CAUTION';
        flags.push('Low Liquidity (<$50K)');
      }

      const isDust = valueUsd < 1;
      if (riskLevel === 'HIGH_RISK') {
        riskyCount++;
        penalty += isDust ? 3 : 18;
      } else if (riskLevel === 'CAUTION') {
        cautionCount++;
        penalty += isDust ? 1 : 6;
      }

      return {
        mint: holding.mint,
        symbol: cg?.symbol || `${holding.mint.slice(0, 4)}…${holding.mint.slice(-4)}`,
        name: cg?.name || 'Unverified SPL Token',
        imageUrl: cg?.image_url || null,
        program: holding.program,
        uiAmount: holding.uiAmount,
        priceUsd,
        valueUsd,
        liquidityUsd,
        coingeckoListed: Boolean(cg?.coingecko_coin_id),
        mintRevoked: auth?.verified ? !auth.mintAuthority : null,
        freezeRevoked: auth?.verified ? !auth.freezeAuthority : null,
        riskLevel,
        flags
      };
    });

    // Sort by USD value descending so meaningful positions appear first
    enrichedTokens.sort((a, b) => b.valueUsd - a.valueUsd);

    const healthScore = Math.max(15, Math.min(100, 100 - penalty));

    return NextResponse.json({
      address: cleanAddress,
      solBalance: holdings.solBalance,
      totalTokenAccounts: holdings.totalTokenAccounts,
      scannedCount: enrichedTokens.length,
      totalTrackedUsd,
      healthScore,
      riskyCount,
      cautionCount,
      tokens: enrichedTokens,
      dataTier: getActiveDataTier(),
      checkedAt: new Date().toISOString()
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to scan wallet';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
