# TailGuard: Judge Guide

Track 1: Consumer Apps. Everything below can be checked from a browser or `curl`, with no wallet and no API key.

**Live app:** https://tailguard-solana.vercel.app

## What it is

A pre-swap safety checker for Solana tokens. Paste a mint address and get a 0 to 100 safety score from six checks that combine CoinGecko Onchain data with direct Solana RPC reads of mint and freeze authority.

## Check it in a few minutes

1. Open the app and paste any Solana mint into the checker. The six checks are mint and freeze authority (Solana RPC), liquidity depth, pool age, holder distribution, buy and sell pressure, and the CoinGecko GT score.
2. Open the Wallet Risk X-Ray, paste any public Solana address, and read the per-token risk and the overall wallet health score.
3. Call `/api/trending` (above). The `dataTier` field in the response shows which CoinGecko tier served the data.

```bash
curl -s https://tailguard-solana.vercel.app/api/trending
curl -s https://tailguard-solana.vercel.app/actions.json
```

## Data sources

- **CoinGecko:** CoinGecko Onchain API (trending pools, token info, multi-token lookup, pool data) and the CoinGecko search endpoint.
- **Solana:** Solana mainnet RPC for mint and freeze authority and Token-2022 extensions, wallet token balances, a Memo-program safety receipt, and a Solana Actions v2 Blink at `/api/actions/check`.

## What is live and what is only built

| Part | Status |
|---|---|
| Safety checks against live CoinGecko and Solana RPC data | **Live** |
| Wallet Risk X-Ray | **Live** |
| Blink endpoint (`/actions.json`, `/api/actions/check`) | **Live** |
| Memo-program safety receipt | **Built**: needs a connected wallet to sign, so it is not exercised without one |
| Automated tests | **None.** The repository has no test suite; CI runs a type check and a production build |

## Where to look in the code

- [`app/api/`](app/api/): API routes (token, search, trending, wallet, attest, actions)
- [`app/api/actions/check/route.ts`](app/api/actions/check/route.ts): Blink endpoint

## Build locally

```bash
npm ci
npx tsc --noEmit
npm run build
```

GitHub Actions runs the same steps on every push. License: MIT.
