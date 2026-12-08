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
| Automated tests | **Live in CI**: unit tests in `tests/*.test.ts` run with `npm test` on every push, together with the type check and production build |

## Where to look in the code

- [`app/api/`](app/api/): API routes (token, search, trending, wallet, attest, actions)
- [`app/api/actions/check/route.ts`](app/api/actions/check/route.ts): Blink endpoint

## Build locally

```bash
npm ci
npx tsc --noEmit
npm test
npm run build
```

GitHub Actions runs the same steps on every push. License: MIT.

## Attribution, scope and builder record

- **CoinGecko attribution:** every page, including embeds, links to [Powered by CoinGecko API](https://www.coingecko.com/en/api). Verify the data tier: `curl -s https://tailguard-solana.vercel.app/api/trending | grep -o '"dataTier":"[^"]*"'`
- **Live vs. user-signed:** safety checks, wallet risk X-Ray, trending feed and the Blink endpoint are computed server-side from live CoinGecko Onchain data and Solana RPC reads. The Memo-program safety receipt is built by the app but only lands on-chain when a connected wallet signs it.
- **Third parties:** CoinGecko, Solana RPC, the Solana Actions/Blinks spec and Phantom-style wallets are public APIs and open standards that we call. No partnership or endorsement is implied, and nothing here is published as an npm package.
- **Builder track record (@TranDuy-eth):** [stockguard-base](https://github.com/TranDuy-eth/stockguard-base) (Base mainnet vault, verified source), [treasuryguard-celo](https://github.com/TranDuy-eth/treasuryguard-celo), [veripulse-ai](https://github.com/TranDuy-eth/veripulse-ai), [tailguard-solana](https://github.com/TranDuy-eth/tailguard-solana), [solpulse-analytics](https://github.com/TranDuy-eth/solpulse-analytics), [solquant-markets](https://github.com/TranDuy-eth/solquant-markets), [geckopilot-agent](https://github.com/TranDuy-eth/geckopilot-agent), [seekertap-solana](https://github.com/TranDuy-eth/seekertap-solana) (native Android app, CI emulator demo).
