import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTokenSafety, formatCompactUsd, formatPoolAge } from '../lib/scoring';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

function pool(over: Record<string, unknown> = {}) {
  return {
    attributes: {
      reserve_in_usd: '1500000',
      volume_usd: { h24: '900000' },
      base_token_price_usd: '1.2',
      price_change_percentage: { h24: '3' },
      pool_created_at: hoursAgo(24 * 180),
      transactions: {
        h24: { buys: 600, sells: 500, unique_traders: 400 },
        h1: { buys: 20, sells: 18 },
      },
      ...over,
    },
  };
}

const token = { symbol: 'TST', total_reserve_in_usd: '1500000', volume_usd: { h24: '900000' }, price_usd: '1.2', coingecko_coin_id: 'tst' };
const info = { gt_score: 82, holders: { count: 90000, distribution_percentage: { top_10: 30, '11_20': 8, '21_40': 10, rest: 52 } } };
const revoked = { verified: true, program: 'spl-token', mintAuthority: null, freezeAuthority: null, hasPermanentDelegate: false, hasNonTransferable: false };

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
  const r = evaluateTokenSafety({ token: token as never, topPools: [pool()] as never, info: info as never, authority: revoked as never });
  assert.equal(r.verdict, 'SAFE');
  assert.ok(r.score >= 80, `score ${r.score}`);
  assert.equal(r.riskFlags.length, 0);
});

test('active freeze authority + thin liquidity => HIGH_RISK', () => {
  const thinToken = { ...token, total_reserve_in_usd: '3000' };
  const r = evaluateTokenSafety({
    token: thinToken as never,
    topPools: [pool({ reserve_in_usd: '3000', pool_created_at: hoursAgo(3) })] as never,
    info: info as never,
    authority: { ...revoked, freezeAuthority: 'FreezeAuth111' } as never,
  });
  assert.equal(r.verdict, 'HIGH_RISK');
  assert.ok(r.score < 50, `score ${r.score}`);
  assert.ok(r.riskFlags.some((f) => /Freeze/i.test(f)));
});

test('active mint authority lowers the score by 22 vs revoked', () => {
  const base = evaluateTokenSafety({ token: token as never, topPools: [pool()] as never, info: info as never, authority: revoked as never });
  const mint = evaluateTokenSafety({ token: token as never, topPools: [pool()] as never, info: info as never, authority: { ...revoked, mintAuthority: 'MintAuth111' } as never });
  assert.equal(base.score - mint.score, 22);
  assert.ok(mint.riskFlags.some((f) => /Mint Authority/i.test(f)));
});

test('unverified RPC authority is neutral, not safe', () => {
  const r = evaluateTokenSafety({ token: token as never, topPools: [pool()] as never, info: info as never, authority: { ...revoked, verified: false } as never });
  assert.equal(r.checks.find((c) => c.id === 'authority')?.status, 'neutral');
});
