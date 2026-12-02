import type { OhlcvPoint } from './coingecko';
import type { SafetyEvaluation } from './scoring';
import type { OnChainAuthorityInfo } from './solana';

export interface TrendingTokenItem {
  mint: string;
  poolAddress: string;
  pairName: string;
  symbol: string;
  imageUrl: string | null;
  dex: string;
  priceUsd: number;
  priceChange24hPct: number;
  liquidityUsd: number;
  volume24hUsd: number;
  poolAgeLabel: string;
  quickRisk: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface SearchResultItem {
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  priceUsd: number;
  liquidityUsd: number;
  dex: string;
  poolAgeLabel: string;
}

export interface TokenSafetyReport {
  mint: string;
  token: {
    address: string;
    name: string;
    symbol: string;
    decimals: number;
    imageUrl: string | null;
    coingeckoCoinId: string | null;
    priceUsd: number;
    fdvUsd: number;
    marketCapUsd: number;
    websites: string[];
    twitterHandle: string | null;
  };
  authority: OnChainAuthorityInfo;
  evaluation: SafetyEvaluation;
  pools: Array<{
    address: string;
    name: string;
    dex: string;
    liquidityUsd: number;
    volume24hUsd: number;
    priceChange24hPct: number;
    poolAgeLabel: string;
  }>;
  ohlcv: OhlcvPoint[];
  dataTier: string;
  checkedAt: string;
}

export interface WalletScanReport {
  address: string;
  solBalance: number;
  totalTokenAccounts: number;
  scannedCount: number;
  totalTrackedUsd: number;
  healthScore: number;
  riskyCount: number;
  cautionCount: number;
  tokens: Array<{
    mint: string;
    symbol: string;
    name: string;
    imageUrl: string | null;
    program: string;
    uiAmount: number;
    priceUsd: number;
    valueUsd: number;
    liquidityUsd: number;
    coingeckoListed: boolean;
    mintRevoked: boolean | null;
    freezeRevoked: boolean | null;
    riskLevel: 'SAFE' | 'CAUTION' | 'HIGH_RISK';
    flags: string[];
  }>;
  dataTier: string;
  checkedAt: string;
}
