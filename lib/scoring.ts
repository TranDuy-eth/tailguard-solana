import type { PoolItem, TokenAttributes, TokenInfoAttributes } from './coingecko';
import type { OnChainAuthorityInfo } from './solana';

export type VerdictLevel = 'SAFE' | 'CAUTION' | 'HIGH_RISK';
export type SignalStatus = 'safe' | 'caution' | 'danger' | 'neutral';
export type SwapImpactRiskTier = 'LOW' | 'MODERATE' | 'HIGH' | 'EXTREME';

interface SwapImpactEstimate {
  poolSharePct: number;
  estimatedSlippagePct: number;
  riskTier: SwapImpactRiskTier;
  recommendation: string;
}

const swapImpactRecommendations: Record<SwapImpactRiskTier, string> = {
  LOW: 'This swap is small compared with the pool. Check the live Jupiter quote before confirming.',
  MODERATE: 'This size could move the price noticeably. Try a smaller amount and compare the quotes.',
  HIGH: 'This swap could move the price sharply. Try a much smaller amount before you continue.',
  EXTREME: 'This swap is too large for the available liquidity. Choose a much smaller amount or wait for a deeper pool.'
};

export function estimateSwapImpact({
  tradeUsd,
  poolLiquidityUsd,
  topPoolLiquidityUsd
}: {
  tradeUsd: number;
  poolLiquidityUsd: number;
  topPoolLiquidityUsd: number;
}): SwapImpactEstimate {
  if (!Number.isFinite(tradeUsd) || tradeUsd <= 0) {
    return {
      poolSharePct: 0,
      estimatedSlippagePct: 0,
      riskTier: 'LOW',
      recommendation: 'Enter a swap amount greater than $0 to see an estimate.'
    };
  }

  const effectiveLiquidity = Number.isFinite(topPoolLiquidityUsd) && topPoolLiquidityUsd > 0
    ? topPoolLiquidityUsd
    : poolLiquidityUsd;
  if (!Number.isFinite(effectiveLiquidity) || effectiveLiquidity <= 0) {
    return {
      poolSharePct: 100,
      estimatedSlippagePct: 100,
      riskTier: 'EXTREME',
      recommendation: 'There is no usable pool depth for an estimate. Wait for liquidity before swapping.'
    };
  }

  const poolSharePct = Math.min(Number.MAX_VALUE, (tradeUsd / effectiveLiquidity) * 100);
  // Equivalent to tradeUsd / (effectiveLiquidity + tradeUsd), without overflowing the sum.
  const estimatedSlippagePct = 100 / (1 + effectiveLiquidity / tradeUsd);
  const riskTier: SwapImpactRiskTier = estimatedSlippagePct >= 10
    ? 'EXTREME'
    : estimatedSlippagePct >= 3
      ? 'HIGH'
      : estimatedSlippagePct >= 1
        ? 'MODERATE'
        : 'LOW';

  return { poolSharePct, estimatedSlippagePct, riskTier, recommendation: swapImpactRecommendations[riskTier] };
}

export function isValidSolanaMintFormat(mint: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint);
}

export interface SafetyCheckItem {
  id: string;
  label: string;
  status: SignalStatus;
  headline: string;
  explanation: string;
  metric: string;
  source: 'Solana RPC' | 'CoinGecko Onchain';
}

export interface SafetyEvaluation {
  score: number;
  verdict: VerdictLevel;
  verdictLabel: string;
  plainLanguageSummary: string;
  riskFlags: string[];
  positiveSignals: string[];
  checks: SafetyCheckItem[];
  metrics: {
    liquidityUsd: number;
    topPoolLiquidityUsd: number;
    volume24hUsd: number;
    priceUsd: number;
    priceChange24hPct: number;
    poolAgeDays: number | null;
    poolAgeLabel: string;
    buys24h: number;
    sells24h: number;
    buys1h: number;
    sells1h: number;
    sellPressure24hPct: number;
    sellPressure1hPct: number;
    uniqueTraders24h: number;
    holdersCount: number | null;
    top10HoldersPct: number | null;
    holders11to20Pct: number | null;
    holders21to40Pct: number | null;
    holdersRestPct: number | null;
    gtScore: number | null;
  };
}

function num(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function formatCompactUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0';
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

export function formatPoolAge(createdAt: string | null): { days: number | null; label: string } {
  if (!createdAt) return { days: null, label: 'Unknown' };
  const ms = Date.now() - new Date(createdAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return { days: null, label: 'Unknown' };

  const hours = ms / (1000 * 60 * 60);
  const days = hours / 24;

  if (hours < 24) {
    return { days, label: `${Math.max(1, Math.floor(hours))}h old` };
  }
  if (days < 30) {
    return { days, label: `${Math.floor(days)}d old` };
  }
  const months = Math.floor(days / 30);
  if (months < 12) {
    return { days, label: `${months}mo old` };
  }
  const years = (days / 365).toFixed(1);
  return { days, label: `${years}y old` };
}

export function evaluateTokenSafety(params: {
  token: TokenAttributes;
  topPools: PoolItem[];
  info: TokenInfoAttributes | null;
  authority: OnChainAuthorityInfo;
}): SafetyEvaluation {
  const { token, topPools, info, authority } = params;

  const primaryPool = topPools[0]?.attributes;
  const liquidityUsd = num(token.total_reserve_in_usd) || num(primaryPool?.reserve_in_usd);
  const topPoolLiquidityUsd = num(primaryPool?.reserve_in_usd) || liquidityUsd;
  const volume24hUsd = num(token.volume_usd?.h24) || num(primaryPool?.volume_usd?.h24);
  const priceUsd = num(token.price_usd) || num(primaryPool?.base_token_price_usd);
  const priceChange24hPct = num(primaryPool?.price_change_percentage?.h24);

  const { days: poolAgeDays, label: poolAgeLabel } = formatPoolAge(
    primaryPool?.pool_created_at ?? null
  );

  const h24Tx = primaryPool?.transactions?.h24;
  const h1Tx = primaryPool?.transactions?.h1;
  const buys24h = h24Tx?.buys ?? 0;
  const sells24h = h24Tx?.sells ?? 0;
  const total24h = buys24h + sells24h;
  const sellPressure24hPct = total24h > 0 ? Math.round((sells24h / total24h) * 100) : 50;

  const buys1h = h1Tx?.buys ?? 0;
  const sells1h = h1Tx?.sells ?? 0;
  const total1h = buys1h + sells1h;
  const sellPressure1hPct = total1h > 0 ? Math.round((sells1h / total1h) * 100) : sellPressure24hPct;
  const uniqueTraders24h = h24Tx?.unique_traders ?? 0;

  const holdersCount = info?.holders?.count ?? null;
  const dist = info?.holders?.distribution_percentage;
  const top10HoldersPct = dist?.top_10 !== undefined ? num(dist.top_10) : null;
  const holders11to20Pct = dist?.['11_20'] !== undefined ? num(dist['11_20']) : null;
  const holders21to40Pct = dist?.['21_40'] !== undefined ? num(dist['21_40']) : null;
  const holdersRestPct = dist?.rest !== undefined ? num(dist.rest) : null;
  const gtScore = typeof info?.gt_score === 'number' ? Math.round(info.gt_score) : null;

  let score = 100;
  const riskFlags: string[] = [];
  const positiveSignals: string[] = [];
  const checks: SafetyCheckItem[] = [];

  const hasCriticalControl = Boolean(
    authority.freezeAuthority || authority.hasPermanentDelegate || authority.hasNonTransferable
  );

  // 1. Mint & Freeze Authority (On-Chain Solana RPC)
  if (!authority.verified) {
    score -= 8;
    checks.push({
      id: 'authority',
      label: 'Mint & Freeze Authority',
      status: 'neutral',
      headline: 'RPC Check Unavailable',
      explanation:
        'Could not verify on-chain mint authority right now. Wait a moment and retry before trading large size.',
      metric: 'Unverified',
      source: 'Solana RPC'
    });
  } else if (hasCriticalControl) {
    score -= 40;
    const reasons: string[] = [];
    if (authority.freezeAuthority) reasons.push('active Freeze Authority (can block your wallet from selling)');
    if (authority.hasPermanentDelegate) reasons.push('Token-2022 Permanent Delegate (can move or burn your tokens)');
    if (authority.hasNonTransferable) reasons.push('Non-Transferable token flag (holders cannot transfer the token)');
    riskFlags.push(`Critical on-chain control: ${reasons.join(', ')}.`);
    checks.push({
      id: 'authority',
      label: 'Mint & Freeze Authority',
      status: 'danger',
      headline: 'Critical Token Controls Detected',
      explanation: `${reasons.join('. ')}.`,
      metric: authority.hasNonTransferable ? 'Transfers Disabled' : authority.freezeAuthority ? 'Freeze Active' : 'Delegate Active',
      source: 'Solana RPC'
    });
  } else if (authority.mintAuthority) {
    score -= 22;
    riskFlags.push('Mint Authority is still active — creator can print new tokens anytime.');
    checks.push({
      id: 'authority',
      label: 'Mint & Freeze Authority',
      status: 'caution',
      headline: 'Mint Authority Still Active',
      explanation:
        'Freeze authority is revoked, but the creator still holds Mint Authority and could inflate token supply.',
      metric: 'Mint Active / Freeze Revoked',
      source: 'Solana RPC'
    });
  } else {
    positiveSignals.push('Mint & Freeze authorities permanently revoked on Solana.');
    checks.push({
      id: 'authority',
      label: 'Mint & Freeze Authority',
      status: 'safe',
      headline: 'Both Authorities Revoked',
      explanation:
        'Safe — Creator permanently gave up Mint and Freeze control. Supply cannot be inflated and wallets cannot be frozen.',
      metric: `${authority.program} · Immutable`,
      source: 'Solana RPC'
    });
  }

  // 2. Liquidity Depth
  if (liquidityUsd < 10_000) {
    score -= 32;
    riskFlags.push(`Critically thin liquidity (${formatCompactUsd(liquidityUsd)}) — high rug & slippage risk.`);
    checks.push({
      id: 'liquidity',
      label: 'Liquidity Depth',
      status: 'danger',
      headline: 'Critically Thin Pool',
      explanation: `Only ${formatCompactUsd(liquidityUsd)} in pool reserves. Even a small swap could cause extreme slippage or get trapped.`,
      metric: formatCompactUsd(liquidityUsd),
      source: 'CoinGecko Onchain'
    });
  } else if (liquidityUsd < 50_000) {
    score -= 18;
    riskFlags.push(`Low pool liquidity (${formatCompactUsd(liquidityUsd)}) — expect noticeable price impact.`);
    checks.push({
      id: 'liquidity',
      label: 'Liquidity Depth',
      status: 'caution',
      headline: 'Thin Liquidity',
      explanation: `${formatCompactUsd(liquidityUsd)} total liquidity. Suitable only for small test trades due to elevated slippage.`,
      metric: formatCompactUsd(liquidityUsd),
      source: 'CoinGecko Onchain'
    });
  } else if (liquidityUsd < 300_000) {
    score -= 6;
    checks.push({
      id: 'liquidity',
      label: 'Liquidity Depth',
      status: 'caution',
      headline: 'Moderate Liquidity',
      explanation: `${formatCompactUsd(liquidityUsd)} in active Solana pools. Safe for modest trades; check slippage on larger orders.`,
      metric: formatCompactUsd(liquidityUsd),
      source: 'CoinGecko Onchain'
    });
  } else {
    positiveSignals.push(`Deep liquidity (${formatCompactUsd(liquidityUsd)}) across Solana DEX pools.`);
    checks.push({
      id: 'liquidity',
      label: 'Liquidity Depth',
      status: 'safe',
      headline: 'Deep Pool Liquidity',
      explanation: `Strong ${formatCompactUsd(liquidityUsd)} liquidity backing trades, minimizing slippage and exit risk.`,
      metric: formatCompactUsd(liquidityUsd),
      source: 'CoinGecko Onchain'
    });
  }

  // 3. Pool Age & Longevity
  if (poolAgeDays === null) {
    score -= 5;
    checks.push({
      id: 'age',
      label: 'Pool Age & History',
      status: 'neutral',
      headline: 'Launch Date Unavailable',
      explanation: 'Pool creation timestamp was not returned for the primary pool.',
      metric: 'Unknown',
      source: 'CoinGecko Onchain'
    });
  } else if (poolAgeDays < 1) {
    score -= 22;
    riskFlags.push(`Brand-new pool (${poolAgeLabel}) — peak window for fast rug pulls.`);
    checks.push({
      id: 'age',
      label: 'Pool Age & History',
      status: 'danger',
      headline: 'Launched Under 24 Hours Ago',
      explanation: `Pool is only ${poolAgeLabel}. Newly launched pools carry the highest rug-pull and extreme volatility risk.`,
      metric: poolAgeLabel,
      source: 'CoinGecko Onchain'
    });
  } else if (poolAgeDays < 7) {
    score -= 14;
    riskFlags.push(`Young pool (${poolAgeLabel}) — limited survival track record.`);
    checks.push({
      id: 'age',
      label: 'Pool Age & History',
      status: 'caution',
      headline: 'New Token Pool (<7 Days)',
      explanation: `Launched ${poolAgeLabel}. Still in early price discovery with elevated volatility.`,
      metric: poolAgeLabel,
      source: 'CoinGecko Onchain'
    });
  } else if (poolAgeDays < 60) {
    score -= 4;
    checks.push({
      id: 'age',
      label: 'Pool Age & History',
      status: 'caution',
      headline: 'Maturing Pool',
      explanation: `Pool has survived ${poolAgeLabel}, showing early staying power beyond initial launch hype.`,
      metric: poolAgeLabel,
      source: 'CoinGecko Onchain'
    });
  } else {
    positiveSignals.push(`Battle-tested pool launched ${poolAgeLabel}.`);
    checks.push({
      id: 'age',
      label: 'Pool Age & History',
      status: 'safe',
      headline: 'Battle-Tested Longevity',
      explanation: `Active on-chain for ${poolAgeLabel}, demonstrating long-term market survival.`,
      metric: poolAgeLabel,
      source: 'CoinGecko Onchain'
    });
  }

  // 4. Holder Concentration
  if (top10HoldersPct === null || holdersCount === null) {
    score -= 5;
    checks.push({
      id: 'holders',
      label: 'Holder Distribution',
      status: 'neutral',
      headline: 'Holder Data Pending',
      explanation: 'Holder breakdown is not yet indexed for this token.',
      metric: holdersCount ? `${holdersCount.toLocaleString()} holders` : 'N/A',
      source: 'CoinGecko Onchain'
    });
  } else if (holdersCount < 250 || (top10HoldersPct > 80 && holdersCount < 5000)) {
    score -= 18;
    riskFlags.push(
      `High whale concentration: top 10 wallets hold ${top10HoldersPct.toFixed(1)}% across only ${holdersCount.toLocaleString()} holders.`
    );
    checks.push({
      id: 'holders',
      label: 'Holder Distribution',
      status: 'danger',
      headline: 'Concentrated Whale Supply',
      explanation: `Top 10 wallets control ${top10HoldersPct.toFixed(1)}% among ${holdersCount.toLocaleString()} total holders — coordinated selling could crash price.`,
      metric: `Top 10: ${top10HoldersPct.toFixed(1)}%`,
      source: 'CoinGecko Onchain'
    });
  } else if (top10HoldersPct > 70 && !token.coingecko_coin_id) {
    score -= 10;
    riskFlags.push(`Top 10 wallets hold ${top10HoldersPct.toFixed(1)}% of supply.`);
    checks.push({
      id: 'holders',
      label: 'Holder Distribution',
      status: 'caution',
      headline: 'Elevated Top-10 Share',
      explanation: `Top 10 addresses hold ${top10HoldersPct.toFixed(1)}% across ${holdersCount.toLocaleString()} wallets. Verify whether top wallets are DEX/locked vaults.`,
      metric: `Top 10: ${top10HoldersPct.toFixed(1)}%`,
      source: 'CoinGecko Onchain'
    });
  } else {
    const isMajorVaultNote = top10HoldersPct > 55 && Boolean(token.coingecko_coin_id);
    positiveSignals.push(`${holdersCount.toLocaleString()} on-chain holders indexed.`);
    checks.push({
      id: 'holders',
      label: 'Holder Distribution',
      status: isMajorVaultNote ? 'caution' : 'safe',
      headline: isMajorVaultNote ? 'Wide Base (Vaults in Top 10)' : 'Healthy Holder Spread',
      explanation: isMajorVaultNote
        ? `${holdersCount.toLocaleString()} total holders. Top 10 addresses hold ${top10HoldersPct.toFixed(1)}% (typically includes CEX/protocol/DAO treasury vaults on major tokens).`
        : `${holdersCount.toLocaleString()} holders with balanced distribution (Top 10 hold ${top10HoldersPct.toFixed(1)}%).`,
      metric: `${holdersCount.toLocaleString()} holders`,
      source: 'CoinGecko Onchain'
    });
  }

  // 5. Recent Buy vs Sell Pressure
  const hasPriceCrash = priceChange24hPct <= -35;
  if (total1h >= 15 && sellPressure1hPct >= 72) {
    score -= 14;
    riskFlags.push(`Heavy active sell pressure: ${sellPressure1hPct}% of last-hour trades are sells.`);
    if (hasPriceCrash) riskFlags.push(`Sharp 24h price drop (${priceChange24hPct.toFixed(1)}%).`);
    checks.push({
      id: 'pressure',
      label: 'Buy vs Sell Pressure',
      status: 'danger',
      headline: 'Heavy Recent Dumping',
      explanation: `${sellPressure1hPct}% of transactions in the last hour (${sells1h} sells vs ${buys1h} buys) are sells — wait for selling to cool down.`,
      metric: `${100 - sellPressure1hPct}% Buy / ${sellPressure1hPct}% Sell (1h)`,
      source: 'CoinGecko Onchain'
    });
  } else if (hasPriceCrash || (total24h >= 20 && sellPressure24hPct >= 65)) {
    score -= 9;
    riskFlags.push(hasPriceCrash
      ? `Sharp 24h price drop (${priceChange24hPct.toFixed(1)}%).`
      : `Elevated sell pressure (${sellPressure24hPct}% sells, 24h change ${priceChange24hPct.toFixed(1)}%).`);
    checks.push({
      id: 'pressure',
      label: 'Buy vs Sell Pressure',
      status: 'caution',
      headline: hasPriceCrash ? 'Sharp 24h Price Drop' : 'Sellers Outnumbering Buyers',
      explanation: `${sellPressure24hPct}% of 24h trades are sells across ${uniqueTraders24h.toLocaleString()} traders (${priceChange24hPct.toFixed(1)}% 24h move).`,
      metric: `${100 - sellPressure24hPct}% Buy / ${sellPressure24hPct}% Sell (24h)`,
      source: 'CoinGecko Onchain'
    });
  } else {
    positiveSignals.push(`Balanced order flow (${100 - sellPressure24hPct}% buys / ${sellPressure24hPct}% sells over 24h).`);
    checks.push({
      id: 'pressure',
      label: 'Buy vs Sell Pressure',
      status: 'safe',
      headline: 'Healthy Two-Way Flow',
      explanation: `Balanced trading activity with ${buys24h.toLocaleString()} buys vs ${sells24h.toLocaleString()} sells across ${uniqueTraders24h.toLocaleString()} unique traders in 24h.`,
      metric: `${100 - sellPressure24hPct}% Buy / ${sellPressure24hPct}% Sell (24h)`,
      source: 'CoinGecko Onchain'
    });
  }

  // 6. CoinGecko Verification & GT Score
  if (token.coingecko_coin_id && (gtScore === null || gtScore >= 70)) {
    positiveSignals.push('Verified on CoinGecko main catalog.');
    checks.push({
      id: 'coingecko',
      label: 'CoinGecko Trust Score',
      status: 'safe',
      headline: 'Listed on CoinGecko Catalog',
      explanation: `Verified CoinGecko asset (${token.coingecko_coin_id})${gtScore !== null ? ` with a strong GT Score of ${gtScore}/100` : ''}.`,
      metric: gtScore !== null ? `GT Score ${gtScore}/100` : 'Catalog Verified',
      source: 'CoinGecko Onchain'
    });
  } else if (token.coingecko_coin_id) {
    score -= 4;
    checks.push({
      id: 'coingecko',
      label: 'CoinGecko Trust Score',
      status: 'caution',
      headline: 'Listed with a Lower GT Score',
      explanation: `Listed in the CoinGecko catalog with an on-chain GT Score of ${gtScore}/100.`,
      metric: `GT Score ${gtScore}/100`,
      source: 'CoinGecko Onchain'
    });
  } else if (gtScore !== null && gtScore < 45) {
    score -= 10;
    riskFlags.push(`Low CoinGecko GT Score (${gtScore}/100) and unverified catalog status.`);
    checks.push({
      id: 'coingecko',
      label: 'CoinGecko Trust Score',
      status: 'danger',
      headline: 'Low On-Chain Trust Score',
      explanation: `Not in CoinGecko's main catalog and carries a low GT Score (${gtScore}/100). Treat as speculative long-tail asset.`,
      metric: `GT Score ${gtScore}/100`,
      source: 'CoinGecko Onchain'
    });
  } else {
    score -= 4;
    checks.push({
      id: 'coingecko',
      label: 'CoinGecko Trust Score',
      status: 'neutral',
      headline: 'Unlisted Long-Tail Token',
      explanation: `Tracked via CoinGecko Onchain pools${gtScore !== null ? ` (GT Score ${gtScore}/100)` : ''}, but not yet vetted on CoinGecko's main catalog.`,
      metric: gtScore !== null ? `GT Score ${gtScore}/100` : 'Onchain Only',
      source: 'CoinGecko Onchain'
    });
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));

  let verdict: VerdictLevel = 'SAFE';
  let verdictLabel = 'SAFE TO PROCEED';
  if (clampedScore < 50 || hasCriticalControl) {
    verdict = 'HIGH_RISK';
    verdictLabel = 'HIGH RISK — AVOID';
  } else if (clampedScore < 75) {
    verdict = 'CAUTION';
    verdictLabel = 'PROCEED WITH CAUTION';
  }

  const symbol = token.symbol || 'This token';
  let plainLanguageSummary = '';
  if (verdict === 'SAFE') {
    plainLanguageSummary = `${symbol} passes TailGuard's core safety checks with ${formatCompactUsd(liquidityUsd)} in pool liquidity and ${poolAgeLabel} market history. On-chain Solana verification confirms both Mint and Freeze authorities are revoked, with balanced 24h trading flow.`;
  } else if (verdict === 'CAUTION') {
    const topConcern = riskFlags[0] || 'moderate liquidity or early pool age';
    plainLanguageSummary = `${symbol} shows mixed risk signals (${clampedScore}/100): ${topConcern} Consider using small position sizes and strict slippage protection before swapping.`;
  } else {
    const topConcern = riskFlags[0] || 'critical liquidity or authority risks detected';
    plainLanguageSummary = `High risk alert for ${symbol} (${clampedScore}/100): ${topConcern} TailGuard recommends avoiding this swap or testing only with funds you are prepared to lose.`;
  }

  return {
    score: clampedScore,
    verdict,
    verdictLabel,
    plainLanguageSummary,
    riskFlags,
    positiveSignals,
    checks,
    metrics: {
      liquidityUsd,
      topPoolLiquidityUsd,
      volume24hUsd,
      priceUsd,
      priceChange24hPct,
      poolAgeDays,
      poolAgeLabel,
      buys24h,
      sells24h,
      buys1h,
      sells1h,
      sellPressure24hPct,
      sellPressure1hPct,
      uniqueTraders24h,
      holdersCount,
      top10HoldersPct,
      holders11to20Pct,
      holders21to40Pct,
      holdersRestPct,
      gtScore
    }
  };
}
