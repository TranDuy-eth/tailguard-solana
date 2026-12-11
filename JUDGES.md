# TailGuard Judge Guide

CoinGecko x Solana Track 1, Consumer Apps. The checker, simulator, wallet scanner, and discovery endpoints work without a wallet connection or API key.

Try these steps on the local build to see the latest changes. [Live app](https://tailguard-solana.vercel.app)

## What it is

A pre-swap safety checker for Solana tokens. Paste a mint address and get a 0 to 100 safety score from six checks that combine CoinGecko Onchain data with direct Solana RPC reads of mint and freeze authority.

## Check it in a few minutes

1. Open the checker and paste a Solana token mint. The report covers mint and freeze authority (including Token-2022 controls), liquidity depth, pool age, holder distribution, buy and sell pressure, and CoinGecko’s catalog and GT Score.
2. In **How much are you swapping?**, switch from $100 to $10,000 or enter a custom USD amount. Watch the estimated price impact, share of pool depth, and sizing advice change before opening Jupiter. Compare a token with deep liquidity to a thin pool from the trending list.
3. Select **Copy Shareable Verdict Link** and open the copied `/?mint=<mint>` URL in a new tab. It reloads the verdict for that token. Open `/?tab=wallet` or `/?tab=blink` to try a tab link.
4. Paste a public Solana address into Wallet Risk X-Ray to see the wallet health score and per-token risk.
5. Open `/llms.txt` for the plain-text guide to TailGuard’s safety checks and APIs. Check the `dataTier` field in `/api/trending` to see which CoinGecko tier served the request.

```bash
curl -s http://localhost:3000/llms.txt
curl -s http://localhost:3000/api/trending
curl -s http://localhost:3000/actions.json
```

## Data sources

- **CoinGecko:** CoinGecko Onchain API (trending pools, token info, multi-token lookup, pool data) and the CoinGecko search endpoint.
- **Solana:** Solana mainnet RPC for mint and freeze authority and Token-2022 extensions, wallet token balances, a Memo-program safety receipt, and a Solana Actions v2 Blink at `/api/actions/check`.

## What to verify

| Part | Status |
|---|---|
| Safety checks, trending, and wallet scan | Use live CoinGecko and Solana RPC data |
| Simulator and verdict links | Try the presets and custom amount, then open a copied link |
| Agent and Blink discovery | Open `/llms.txt`, `/actions.json`, and `/api/actions/check` |
| Memo-program safety receipt | Connect a wallet to review and sign the transaction |
| Automated tests | Run 35+ offline tests with `npm test` |

## Where to look in the code

- [`app/api/`](app/api/): API routes (token, search, trending, wallet, attest, actions)
- [`app/api/actions/check/route.ts`](app/api/actions/check/route.ts): Blink endpoint
- [`app/llms.txt/route.ts`](app/llms.txt/route.ts): Agent discovery
- [`lib/scoring.ts`](lib/scoring.ts): Six safety checks and the trade-size impact helper

## Build locally

```bash
npm ci
npx tsc --noEmit
npm test
npm run build
npm run start
```

GitHub Actions runs the type check, offline tests, and production build. TailGuard uses the MIT license.

## Attribution, scope and builder record

- **CoinGecko attribution:** every page, including embeds, links to [Powered by CoinGecko API](https://www.coingecko.com/en/api). Verify the data tier: `curl -s https://tailguard-solana.vercel.app/api/trending | grep -o '"dataTier":"[^"]*"'`
- **Live vs. user-signed:** safety checks, wallet risk X-Ray, trending feed and the Blink endpoint are computed server-side from live CoinGecko Onchain data and Solana RPC reads. The Memo-program safety receipt is built by the app but only lands on-chain when a connected wallet signs it.
- **Third parties:** CoinGecko, Solana RPC, the Solana Actions/Blinks spec and Phantom-style wallets are public APIs and open standards that we call. No partnership or endorsement is implied, and nothing here is published as an npm package.
- **Builder track record (@TranDuy-eth):** [stockguard-base](https://github.com/TranDuy-eth/stockguard-base) (Base mainnet vault, verified source), [treasuryguard-celo](https://github.com/TranDuy-eth/treasuryguard-celo), [veripulse-ai](https://github.com/TranDuy-eth/veripulse-ai), [tailguard-solana](https://github.com/TranDuy-eth/tailguard-solana), [solpulse-analytics](https://github.com/TranDuy-eth/solpulse-analytics), [solquant-markets](https://github.com/TranDuy-eth/solquant-markets), [geckopilot-agent](https://github.com/TranDuy-eth/geckopilot-agent), [seekertap-solana](https://github.com/TranDuy-eth/seekertap-solana) (native Android app, CI emulator demo).
