import { getCached, setCached } from './cache';

export type DataTier =
  | 'CoinGecko Pro/Analyst API'
  | 'CoinGecko Demo API'
  | 'CoinGecko Onchain API';

export interface TxWindowStats {
  buys: number;
  sells: number;
  buyers: number;
  sellers: number;
  unique_traders: number;
}

export interface PoolAttributes {
  address: string;
  name: string;
  pool_created_at: string | null;
  base_token_price_usd: string | null;
  quote_token_price_usd: string | null;
  fdv_usd: string | null;
  market_cap_usd: string | null;
  reserve_in_usd: string | null;
  price_change_percentage?: Record<string, string>;
  transactions?: Record<string, TxWindowStats>;
  volume_usd?: Record<string, string>;
}

export interface PoolItem {
  id: string;
  type: string;
  attributes: PoolAttributes;
  relationships?: {
    base_token?: { data?: { id?: string; type?: string } };
    quote_token?: { data?: { id?: string; type?: string } };
    dex?: { data?: { id?: string; type?: string } };
  };
}

export interface TokenAttributes {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  image_url: string | null;
  coingecko_coin_id: string | null;
  total_supply: string | null;
  normalized_total_supply: string | null;
  price_usd: string | null;
  fdv_usd: string | null;
  total_reserve_in_usd: string | null;
  volume_usd?: { h24?: string };
  market_cap_usd: string | null;
}

export interface TokenWithPoolsResponse {
  data: {
    id: string;
    type: string;
    attributes: TokenAttributes;
    relationships?: {
      top_pools?: { data?: Array<{ id: string; type: string }> };
    };
  };
  included?: PoolItem[];
}

export interface TokenInfoAttributes {
  address?: string;
  name?: string;
  symbol?: string;
  image_url?: string | null;
  coingecko_coin_id?: string | null;
  websites?: string[];
  twitter_handle?: string | null;
  telegram_handle?: string | null;
  discord_url?: string | null;
  description?: string | null;
  gt_score?: number | null;
  gt_score_details?: {
    pool?: number;
    transaction?: number;
    creation?: number;
    info?: number;
    holders?: number;
  } | null;
  holders?: {
    count?: number;
    distribution_percentage?: {
      top_10?: string;
      '11_20'?: string;
      '21_40'?: string;
      rest?: string;
    };
    last_updated?: string;
  } | null;
}

export interface TokenInfoResponse {
  data: {
    id: string;
    type: string;
    attributes: TokenInfoAttributes;
  };
}

export interface OhlcvPoint {
  timestamp: number;
  timeLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

const PUBLIC_ONCHAIN_BASE = 'https://api.geckoterminal.com/api/v2';

function getPrimaryConfig(): { baseUrl: string; headers: Record<string, string>; tier: DataTier } {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  const tierEnv = (process.env.COINGECKO_API_TIER || 'pro').toLowerCase();

  if (apiKey && tierEnv === 'pro') {
    return {
      baseUrl: 'https://pro-api.coingecko.com/api/v3/onchain',
      headers: {
        accept: 'application/json',
        'x-cg-pro-api-key': apiKey
      },
      tier: 'CoinGecko Pro/Analyst API'
    };
  }

  if (apiKey && tierEnv === 'demo') {
    return {
      baseUrl: 'https://api.coingecko.com/api/v3/onchain',
      headers: {
        accept: 'application/json',
        'x-cg-demo-api-key': apiKey
      },
      tier: 'CoinGecko Demo API'
    };
  }

  return {
    baseUrl: PUBLIC_ONCHAIN_BASE,
    headers: {
      accept: 'application/json;version=20230302'
    },
    tier: 'CoinGecko Onchain API'
  };
}

export function getActiveDataTier(): DataTier {
  return getPrimaryConfig().tier;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOnchainJson<T>(path: string, ttlMs = 60_000): Promise<T> {
  const cacheKey = `cg:${path}`;
  const cached = getCached<T>(cacheKey);
  if (cached) return cached;

  const primary = getPrimaryConfig();
  const attempts: Array<{ baseUrl: string; headers: Record<string, string> }> = [
    { baseUrl: primary.baseUrl, headers: primary.headers }
  ];

  // If Pro/Demo key fails (e.g. invalid/expired key), fall back cleanly to CoinGecko's public Onchain API
  if (primary.baseUrl !== PUBLIC_ONCHAIN_BASE) {
    attempts.push({
      baseUrl: PUBLIC_ONCHAIN_BASE,
      headers: { accept: 'application/json;version=20230302' }
    });
  }

  let lastError: Error | null = null;

  for (const attempt of attempts) {
    const url = `${attempt.baseUrl}${path}`;
    for (let retry = 0; retry < 2; retry++) {
      try {
        const res = await fetch(url, {
          headers: attempt.headers,
          cache: 'no-store'
        });

        if (res.status === 429 && retry === 0) {
          await sleep(1200);
          continue;
        }

        if (res.status === 401 || res.status === 403) {
          lastError = new Error(`Auth error ${res.status} on ${attempt.baseUrl}`);
          break; // try next baseUrl fallback
        }

        if (!res.ok) {
          throw new Error(`CoinGecko Onchain API returned ${res.status} for ${path}`);
        }

        const data = (await res.json()) as T;
        setCached(cacheKey, data, ttlMs);
        return data;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (retry === 0) await sleep(600);
      }
    }
  }

  throw lastError || new Error(`Failed to fetch ${path}`);
}

export async function fetchSolanaTokenWithPools(mint: string): Promise<TokenWithPoolsResponse> {
  return fetchOnchainJson<TokenWithPoolsResponse>(
    `/networks/solana/tokens/${encodeURIComponent(mint)}?include=top_pools`,
    45_000
  );
}

export async function fetchSolanaTokenInfo(mint: string): Promise<TokenInfoResponse | null> {
  try {
    return await fetchOnchainJson<TokenInfoResponse>(
      `/networks/solana/tokens/${encodeURIComponent(mint)}/info`,
      90_000
    );
  } catch {
    return null;
  }
}

export async function fetchPoolOhlcv(poolAddress: string): Promise<OhlcvPoint[]> {
  try {
    const raw = await fetchOnchainJson<{
      data?: { attributes?: { ohlcv_list?: number[][] } };
    }>(`/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/hour?aggregate=1&limit=24`, 60_000);

    const list = raw?.data?.attributes?.ohlcv_list ?? [];
    return list
      .slice()
      .sort((a, b) => a[0] - b[0])
      .map((candle) => {
        const ts = candle[0] * 1000;
        const d = new Date(ts);
        const timeLabel = `${String(d.getUTCHours()).padStart(2, '0')}:00`;
        return {
          timestamp: candle[0],
          timeLabel,
          open: Number(candle[1]),
          high: Number(candle[2]),
          low: Number(candle[3]),
          close: Number(candle[4]),
          volume: Number(candle[5])
        };
      });
  } catch {
    return [];
  }
}

export async function fetchTrendingSolanaPools(): Promise<{ data: PoolItem[]; included?: Array<{ id: string; type: string; attributes: Record<string, unknown> }> }> {
  return fetchOnchainJson(`/networks/solana/trending_pools?include=base_token&page=1`, 60_000);
}

export async function searchSolanaPools(query: string): Promise<{ data: PoolItem[]; included?: Array<{ id: string; type: string; attributes: Record<string, unknown> }> }> {
  return fetchOnchainJson(
    `/search/pools?query=${encodeURIComponent(query)}&network=solana&include=base_token`,
    45_000
  );
}

export async function fetchMultiSolanaTokens(mints: string[]): Promise<Array<{ id: string; attributes: TokenAttributes }>> {
  if (mints.length === 0) return [];
  const batch = mints.slice(0, 30);
  const joined = batch.map((m) => encodeURIComponent(m)).join(',');
  try {
    const res = await fetchOnchainJson<{ data?: Array<{ id: string; attributes: TokenAttributes }> }>(
      `/networks/solana/tokens/multi/${joined}`,
      45_000
    );
    return res.data ?? [];
  } catch {
    return [];
  }
}

export function extractMintFromRelationshipId(relId?: string): string | null {
  if (!relId) return null;
  if (relId.startsWith('solana_')) return relId.slice('solana_'.length);
  return relId;
}
