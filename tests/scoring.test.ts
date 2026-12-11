import test from 'node:test';
import assert from 'node:assert/strict';
import type { PoolAttributes, PoolItem, TokenAttributes, TokenInfoAttributes, TxWindowStats } from '../lib/coingecko';
import {
  estimateSwapImpact,
  evaluateTokenSafety,
  formatCompactUsd,
  formatPoolAge,
  isValidSolanaMintFormat,
  type SafetyCheckItem,
  type SafetyEvaluation
} from '../lib/scoring';
import type { OnChainAuthorityInfo } from '../lib/solana';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

function transactions(buys: number, sells: number): TxWindowStats {
  return { buys, sells, buyers: buys, sellers: sells, unique_traders: buys + sells };
}

function pool(over: Partial<PoolAttributes> = {}): PoolItem {
  return {
    id: 'test-pool',
    type: 'pool',
    attributes: {
      address: 'test-pool',
      name: 'TST / SOL',
      reserve_in_usd: '1500000',
      volume_usd: { h24: '900000' },
      base_token_price_usd: '1.2',
      quote_token_price_usd: null,
      fdv_usd: null,
      market_cap_usd: null,
      price_change_percentage: { h24: '3' },
      pool_created_at: hoursAgo(24 * 180),
      transactions: {
        h24: transactions(600, 500),
        h1: transactions(20, 18),
      },
      ...over,
    },
  };
}

const token: TokenAttributes = {
  address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  name: 'Test Token',
  symbol: 'TST',
  decimals: 6,
  image_url: null,
  coingecko_coin_id: 'tst',
  total_supply: null,
  normalized_total_supply: null,
  price_usd: '1.2',
  fdv_usd: null,
  total_reserve_in_usd: '1500000',
  volume_usd: { h24: '900000' },
  market_cap_usd: null
};
const info: TokenInfoAttributes = {
  gt_score: 82,
  holders: { count: 90_000, distribution_percentage: { top_10: '30', '11_20': '8', '21_40': '10', rest: '52' } }
};
const revoked: OnChainAuthorityInfo = {
  verified: true,
  program: 'SPL Token',
  mintAuthority: null,
  freezeAuthority: null,
  decimals: 6,
  supplyRaw: null,
  extensions: [],
  hasPermanentDelegate: false,
  hasTransferFee: false,
  hasNonTransferable: false
};

function evaluate(overrides: Partial<Parameters<typeof evaluateTokenSafety>[0]> = {}): SafetyEvaluation {
  return evaluateTokenSafety({ token, topPools: [pool()], info, authority: revoked, ...overrides });
}

function check(evaluation: SafetyEvaluation, id: string): SafetyCheckItem {
  const item = evaluation.checks.find((candidate) => candidate.id === id);
  assert.ok(item, `Missing ${id} check`);
  return item;
}

test('formatCompactUsd scales units', () => {
  assert.equal(formatCompactUsd(0), '$0');
  assert.equal(formatCompactUsd(950), '$950');
  assert.equal(formatCompactUsd(12_500), '$12.5K');
  assert.equal(formatCompactUsd(3_400_000), '$3.40M');
  assert.equal(formatCompactUsd(2_100_000_000), '$2.10B');
});

test('formatPoolAge returns hours, days and months labels', () => {
  assert.equal(formatPoolAge(null).label, 'Unknown');
  assert.match(formatPoolAge(hoursAgo(5)).label, /^5h old$/);
  assert.match(formatPoolAge(hoursAgo(24 * 10)).label, /^10d old$/);
  assert.match(formatPoolAge(hoursAgo(24 * 100)).label, /^3mo old$/);
});

test('deep liquidity + revoked authorities + old pool => SAFE', () => {
  const r = evaluate();
  assert.equal(r.verdict, 'SAFE');
  assert.ok(r.score >= 80, `score ${r.score}`);
  assert.equal(r.riskFlags.length, 0);
});

test('active freeze authority + thin liquidity => HIGH_RISK', () => {
  const thinToken = { ...token, total_reserve_in_usd: '3000' };
  const r = evaluate({
    token: thinToken,
    topPools: [pool({ reserve_in_usd: '3000', pool_created_at: hoursAgo(3) })],
    authority: { ...revoked, freezeAuthority: 'FreezeAuth111' },
  });
  assert.equal(r.verdict, 'HIGH_RISK');
  assert.ok(r.score < 50, `score ${r.score}`);
  assert.ok(r.riskFlags.some((f) => /Freeze/i.test(f)));
});

test('active mint authority lowers the score by 22 vs revoked', () => {
  const base = evaluate();
  const mint = evaluate({ authority: { ...revoked, mintAuthority: 'MintAuth111' } });
  assert.equal(base.score - mint.score, 22);
  assert.ok(mint.riskFlags.some((f) => /Mint Authority/i.test(f)));
});

test('unverified RPC authority is neutral, not safe', () => {
  const r = evaluate({ authority: { ...revoked, verified: false } });
  assert.equal(check(r, 'authority').status, 'neutral');
});

test('Token-2022 permanent delegate forces a high-risk verdict at a score of 60', () => {
  const r = evaluate({ authority: { ...revoked, program: 'Token-2022', hasPermanentDelegate: true } });
  assert.equal(r.score, 60);
  assert.equal(r.verdict, 'HIGH_RISK');
  assert.equal(check(r, 'authority').status, 'danger');
  assert.match(r.riskFlags.join(' '), /Permanent Delegate/);
});

test('Token-2022 non-transferable flag forces a high-risk verdict at a score of 60', () => {
  const r = evaluate({ authority: { ...revoked, program: 'Token-2022', hasNonTransferable: true } });
  assert.equal(r.score, 60);
  assert.equal(r.verdict, 'HIGH_RISK');
  assert.equal(check(r, 'authority').status, 'danger');
  assert.equal(check(r, 'authority').metric, 'Transfers Disabled');
  assert.match(r.riskFlags.join(' '), /Non-Transferable/);
});

const liquidityCases = [
  { usd: 9_999, status: 'danger', score: 68, headline: 'Critically Thin Pool' },
  { usd: 10_000, status: 'caution', score: 82, headline: 'Thin Liquidity' },
  { usd: 49_999, status: 'caution', score: 82, headline: 'Thin Liquidity' },
  { usd: 50_000, status: 'caution', score: 94, headline: 'Moderate Liquidity' },
  { usd: 299_999, status: 'caution', score: 94, headline: 'Moderate Liquidity' },
  { usd: 300_000, status: 'safe', score: 100, headline: 'Deep Pool Liquidity' }
];

for (const { usd, status, score, headline } of liquidityCases) {
  test(`liquidity of $${usd} scores as ${headline}`, () => {
    const r = evaluate({ token: { ...token, total_reserve_in_usd: String(usd) } });
    const liquidity = check(r, 'liquidity');
    assert.equal(liquidity.status, status);
    assert.equal(liquidity.headline, headline);
    assert.equal(r.score, score);
  });
}

const ageCases = [
  { hours: 23, status: 'danger', score: 78, label: '23h old' },
  { hours: 24, status: 'caution', score: 86, label: '1d old' },
  { hours: 24 * 7, status: 'caution', score: 96, label: '7d old' },
  { hours: 24 * 59, status: 'caution', score: 96, label: '1mo old' },
  { hours: 24 * 60, status: 'safe', score: 100, label: '2mo old' }
];

for (const { hours, status, score, label } of ageCases) {
  test(`pool age of ${hours} hours gets the correct tier`, (context) => {
    context.mock.method(Date, 'now', () => Date.UTC(2026, 0, 1));
    const r = evaluate({ topPools: [pool({ pool_created_at: hoursAgo(hours) })] });
    const age = check(r, 'age');
    assert.equal(age.status, status);
    assert.equal(age.metric, label);
    assert.equal(r.score, score);
  });
}

for (const [name, timestamp] of [
  ['invalid', 'invalid date'],
  ['future', hoursAgo(-24)],
  ['missing', null]
] as const) {
  test(`${name} pool timestamp gives a neutral age check`, () => {
    const r = evaluate({ topPools: [pool({ pool_created_at: timestamp })] });
    assert.equal(r.metrics.poolAgeDays, null);
    assert.equal(check(r, 'age').status, 'neutral');
    assert.equal(r.score, 95);
  });
}

function evaluateHolders(count: number, top10Pct: number, catalogId: string | null = token.coingecko_coin_id) {
  return evaluate({
    token: { ...token, coingecko_coin_id: catalogId },
    info: { ...info, holders: { count, distribution_percentage: { top_10: String(top10Pct) } } }
  });
}

test('249 holders trigger a whale concentration warning', () => {
  const r = evaluateHolders(249, 30);
  assert.equal(check(r, 'holders').status, 'danger');
  assert.match(r.riskFlags.join(' '), /whale concentration/i);
  assert.equal(r.score, 82);
});

test('250 holders clear the small-holder danger threshold', () => {
  assert.equal(check(evaluateHolders(250, 30), 'holders').status, 'safe');
});

test('over 80% in the top 10 is dangerous with fewer than 5,000 holders', () => {
  assert.equal(check(evaluateHolders(4_999, 80.1), 'holders').status, 'danger');
});

test('exactly 80% in the top 10 stays below the whale danger threshold', () => {
  assert.equal(check(evaluateHolders(4_999, 80, null), 'holders').status, 'caution');
});

test('a catalog-listed token with a broad holder base gets the vault note', () => {
  const r = evaluateHolders(5_000, 85);
  const holders = check(r, 'holders');
  assert.equal(holders.status, 'caution');
  assert.match(holders.explanation, /treasury vaults/);
  assert.equal(r.score, 100);
});

test('missing holder data is neutral', () => {
  const r = evaluate({ info: { ...info, holders: null } });
  assert.equal(check(r, 'holders').status, 'neutral');
});

function evaluateFlow(buys: number, sells: number, priceChange24h = '3'): SafetyEvaluation {
  return evaluate({
    topPools: [pool({
      transactions: { h1: transactions(buys, sells), h24: transactions(400, 400) },
      price_change_percentage: { h24: priceChange24h }
    })]
  });
}

test('72% sells in the last hour triggers a dump warning', () => {
  const r = evaluateFlow(7, 18);
  assert.equal(r.metrics.sellPressure1hPct, 72);
  assert.equal(check(r, 'pressure').status, 'danger');
  assert.equal(r.score, 86);
});

test('15 hourly trades are enough for a dump warning', () => {
  assert.equal(check(evaluateFlow(4, 11), 'pressure').status, 'danger');
});

test('14 hourly trades are too few for a dump warning', () => {
  assert.equal(check(evaluateFlow(3, 11), 'pressure').status, 'safe');
});

test('71% sells remains below the hourly dump threshold', () => {
  assert.equal(check(evaluateFlow(29, 71), 'pressure').status, 'safe');
});

test('a 35% daily crash is flagged with balanced transactions', () => {
  const r = evaluateFlow(20, 20, '-35');
  assert.equal(check(r, 'pressure').status, 'caution');
  assert.match(r.riskFlags.join(' '), /24h price drop.*-35\.0%/);
  assert.equal(r.score, 91);
});

test('a daily drop smaller than 35% does not trigger the crash flag', () => {
  assert.equal(check(evaluateFlow(20, 20, '-34.99'), 'pressure').status, 'safe');
});

test('the daily crash flag remains visible during an hourly dump', () => {
  const r = evaluateFlow(7, 18, '-40');
  assert.equal(check(r, 'pressure').status, 'danger');
  assert.match(r.riskFlags.join(' '), /24h price drop/);
});

const trustCases = [
  { catalog: 'tst', score: 70, status: 'safe', total: 100 },
  { catalog: 'tst', score: 69, status: 'caution', total: 96 },
  { catalog: 'tst', score: null, status: 'safe', total: 100 },
  { catalog: null, score: 44, status: 'danger', total: 90 },
  { catalog: null, score: 45, status: 'neutral', total: 96 },
  { catalog: null, score: 70, status: 'neutral', total: 96 },
  { catalog: null, score: null, status: 'neutral', total: 96 }
];

for (const { catalog, score, status, total } of trustCases) {
  test(`${catalog ? 'catalog-listed' : 'unlisted'} token with GT Score ${score ?? 'unavailable'} is ${status}`, () => {
    const r = evaluate({ token: { ...token, coingecko_coin_id: catalog }, info: { ...info, gt_score: score } });
    assert.equal(check(r, 'coingecko').status, status);
    assert.equal(r.score, total);
  });
}

const thinPoolCases = [
  { tradeUsd: 100, tier: 'MODERATE' },
  { tradeUsd: 500, tier: 'HIGH' },
  { tradeUsd: 2_500, tier: 'EXTREME' },
  { tradeUsd: 10_000, tier: 'EXTREME' }
];

for (const { tradeUsd, tier } of thinPoolCases) {
  test(`$${tradeUsd} in a thin top pool gives ${tier} size risk`, () => {
    const result = estimateSwapImpact({ tradeUsd, poolLiquidityUsd: 500_000, topPoolLiquidityUsd: 5_000 });
    assert.equal(result.poolSharePct, (tradeUsd / 5_000) * 100);
    assert.ok(Math.abs(result.estimatedSlippagePct - (tradeUsd / (5_000 + tradeUsd)) * 100) < 1e-10);
    assert.equal(result.riskTier, tier);
    assert.ok(result.recommendation.length > 0);
  });

  test(`$${tradeUsd} in a deep top pool gives LOW size risk`, () => {
    const result = estimateSwapImpact({ tradeUsd, poolLiquidityUsd: 3_000_000, topPoolLiquidityUsd: 1_500_000 });
    assert.ok(result.estimatedSlippagePct > 0 && result.estimatedSlippagePct < 1);
    assert.equal(result.riskTier, 'LOW');
  });
}

test('impact falls back to aggregate depth when the top pool is unavailable', () => {
  const result = estimateSwapImpact({ tradeUsd: 500, poolLiquidityUsd: 10_000, topPoolLiquidityUsd: 0 });
  assert.equal(result.poolSharePct, 5);
  assert.equal(result.riskTier, 'HIGH');
});

test('zero liquidity gives extreme risk and finite percentages', () => {
  const result = estimateSwapImpact({ tradeUsd: 100, poolLiquidityUsd: 0, topPoolLiquidityUsd: 0 });
  assert.equal(result.riskTier, 'EXTREME');
  assert.equal(result.estimatedSlippagePct, 100);
  assert.ok(Number.isFinite(result.poolSharePct));
  assert.match(result.recommendation, /no usable pool depth/);
});

test('invalid trade sizes give zero impact and an amount prompt', () => {
  for (const tradeUsd of [0, -500, NaN, Infinity]) {
    const result = estimateSwapImpact({ tradeUsd, poolLiquidityUsd: 5_000, topPoolLiquidityUsd: 5_000 });
    assert.equal(result.poolSharePct, 0);
    assert.equal(result.estimatedSlippagePct, 0);
    assert.match(result.recommendation, /Enter a swap amount/);
  }
});

test('very large trades keep impact within 100% and pool share finite', () => {
  const result = estimateSwapImpact({ tradeUsd: Number.MAX_VALUE, poolLiquidityUsd: 1, topPoolLiquidityUsd: 1 });
  assert.equal(result.estimatedSlippagePct, 100);
  assert.ok(Number.isFinite(result.poolSharePct));
});

test('Solana mint format accepts a real mint and both valid length boundaries', () => {
  for (const mint of [token.address, '1'.repeat(32), 'z'.repeat(44)]) {
    assert.equal(isValidSolanaMintFormat(mint), true);
  }
});

test('Solana mint format rejects empty, short, and long strings', () => {
  for (const mint of ['', 'A'.repeat(31), 'A'.repeat(45)]) {
    assert.equal(isValidSolanaMintFormat(mint), false);
  }
});

for (const invalid of ['0', 'O', 'I', 'l', '-', ' ', '\n']) {
  test(`Solana mint format rejects ${JSON.stringify(invalid)}`, () => {
    assert.equal(isValidSolanaMintFormat(`${'a'.repeat(32)}${invalid}`), false);
  });
}
