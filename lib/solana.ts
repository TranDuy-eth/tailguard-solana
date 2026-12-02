import { Connection, PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';
import { getCached, setCached } from './cache';

const PRIMARY_RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const FALLBACK_RPC = 'https://solana-rpc.publicnode.com';

const SPL_TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const TOKEN_2022_PROGRAM_ID = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

export interface OnChainAuthorityInfo {
  verified: boolean;
  program: 'SPL Token' | 'Token-2022' | 'Unknown';
  mintAuthority: string | null;
  freezeAuthority: string | null;
  decimals: number | null;
  supplyRaw: string | null;
  extensions: string[];
  hasPermanentDelegate: boolean;
  hasTransferFee: boolean;
  hasNonTransferable: boolean;
}

export interface WalletTokenHolding {
  mint: string;
  uiAmount: number;
  decimals: number;
  program: 'SPL Token' | 'Token-2022';
}

export interface WalletHoldingsResult {
  address: string;
  solBalance: number;
  tokens: WalletTokenHolding[];
  totalTokenAccounts: number;
}

export function isValidSolanaAddress(address: string): boolean {
  try {
    const pk = new PublicKey(address.trim());
    return PublicKey.isOnCurve(pk.toBytes()) || Boolean(pk.toBase58());
  } catch {
    return false;
  }
}

async function withRpcFallback<T>(fn: (connection: Connection) => Promise<T>): Promise<T> {
  const endpoints = PRIMARY_RPC === FALLBACK_RPC ? [PRIMARY_RPC] : [PRIMARY_RPC, FALLBACK_RPC];
  let lastError: unknown = null;

  for (const endpoint of endpoints) {
    try {
      const connection = new Connection(endpoint, 'confirmed');
      return await fn(connection);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('All Solana RPC endpoints failed');
}

export async function fetchOnChainMintAuthority(mint: string): Promise<OnChainAuthorityInfo> {
  const cacheKey = `rpc:mint:${mint}`;
  const cached = getCached<OnChainAuthorityInfo>(cacheKey);
  if (cached) return cached;

  const fallback: OnChainAuthorityInfo = {
    verified: false,
    program: 'Unknown',
    mintAuthority: null,
    freezeAuthority: null,
    decimals: null,
    supplyRaw: null,
    extensions: [],
    hasPermanentDelegate: false,
    hasTransferFee: false,
    hasNonTransferable: false
  };

  try {
    const pubkey = new PublicKey(mint);
    const result = await withRpcFallback(async (connection) => {
      const accountInfo = await connection.getParsedAccountInfo(pubkey);
      const val = accountInfo.value;
      if (!val || typeof val.data !== 'object' || !('parsed' in val.data)) {
        return fallback;
      }

      const ownerStr = val.owner.toBase58();
      const program: OnChainAuthorityInfo['program'] =
        ownerStr === TOKEN_2022_PROGRAM_ID.toBase58()
          ? 'Token-2022'
          : ownerStr === SPL_TOKEN_PROGRAM_ID.toBase58()
            ? 'SPL Token'
            : 'Unknown';

      const parsed = val.data.parsed as {
        type?: string;
        info?: {
          mintAuthority?: string | null;
          freezeAuthority?: string | null;
          decimals?: number;
          supply?: string;
          extensions?: Array<{ extension?: string }>;
        };
      };

      const info = parsed?.info;
      if (!info) return fallback;

      const extensionNames = (info.extensions ?? [])
        .map((e) => e.extension || '')
        .filter(Boolean);

      return {
        verified: true,
        program,
        mintAuthority: info.mintAuthority ?? null,
        freezeAuthority: info.freezeAuthority ?? null,
        decimals: typeof info.decimals === 'number' ? info.decimals : null,
        supplyRaw: info.supply ?? null,
        extensions: extensionNames,
        hasPermanentDelegate: extensionNames.includes('permanentDelegate'),
        hasTransferFee: extensionNames.includes('transferFeeConfig'),
        hasNonTransferable: extensionNames.includes('nonTransferable')
      };
    });

    setCached(cacheKey, result, 120_000);
    return result;
  } catch {
    return fallback;
  }
}

export async function fetchWalletHoldings(walletAddress: string): Promise<WalletHoldingsResult> {
  const cacheKey = `rpc:wallet:${walletAddress}`;
  const cached = getCached<WalletHoldingsResult>(cacheKey);
  if (cached) return cached;

  const owner = new PublicKey(walletAddress);

  const result = await withRpcFallback(async (connection) => {
    const [lamports, splAccounts, token2022Accounts] = await Promise.all([
      connection.getBalance(owner),
      connection.getParsedTokenAccountsByOwner(owner, { programId: SPL_TOKEN_PROGRAM_ID }),
      connection
        .getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID })
        .catch(() => ({ value: [] }))
    ]);

    const holdingsMap = new Map<string, WalletTokenHolding>();

    const ingest = (
      accounts: typeof splAccounts.value,
      program: 'SPL Token' | 'Token-2022'
    ) => {
      for (const acc of accounts) {
        const parsed = acc.account.data.parsed as {
          info?: {
            mint?: string;
            tokenAmount?: { uiAmount?: number | null; decimals?: number };
          };
        };
        const mint = parsed?.info?.mint;
        const uiAmount = parsed?.info?.tokenAmount?.uiAmount ?? 0;
        const decimals = parsed?.info?.tokenAmount?.decimals ?? 0;
        if (!mint || !uiAmount || uiAmount <= 0) continue;

        const existing = holdingsMap.get(mint);
        if (existing) {
          existing.uiAmount += uiAmount;
        } else {
          holdingsMap.set(mint, { mint, uiAmount, decimals, program });
        }
      }
    };

    ingest(splAccounts.value, 'SPL Token');
    ingest(token2022Accounts.value, 'Token-2022');

    const allTokens = Array.from(holdingsMap.values());
    const topTokens = allTokens.slice(0, 20);

    return {
      address: walletAddress,
      solBalance: lamports / 1e9,
      tokens: topTokens,
      totalTokenAccounts: allTokens.length
    };
  });

  setCached(cacheKey, result, 30_000);
  return result;
}

export async function buildSafetyMemoTransaction(
  payerAddress: string,
  memoText: string
): Promise<string> {
  const payer = new PublicKey(payerAddress);
  const safeMemo = memoText.slice(0, 480);

  return withRpcFallback(async (connection) => {
    const { blockhash } = await connection.getLatestBlockhash('confirmed');
    const tx = new Transaction({
      feePayer: payer,
      recentBlockhash: blockhash
    });

    tx.add(
      new TransactionInstruction({
        keys: [{ pubkey: payer, isSigner: true, isWritable: true }],
        programId: MEMO_PROGRAM_ID,
        data: Buffer.from(safeMemo, 'utf8')
      })
    );

    const serialized = tx.serialize({
      requireAllSignatures: false,
      verifySignatures: false
    });

    return serialized.toString('base64');
  });
}
