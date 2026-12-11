# TailGuard — Plain-Language Solana Pre-Swap Safety Checker & Blink

[![CI](https://github.com/TranDuy-eth/tailguard-solana/actions/workflows/ci.yml/badge.svg)](https://github.com/TranDuy-eth/tailguard-solana/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**For judges:** [Judge guide (`JUDGES.md`)](JUDGES.md) · [Live app](https://tailguard-solana.vercel.app)

> **Built for "Long Tail: A CoinGecko API Hackathon on Solana" (Track 1: Consumer Apps)**

TailGuard helps you review a Solana token before swapping. Paste a token mint to get a **0–100 safety score** and a plain-language verdict based on CoinGecko Onchain data and Solana RPC checks. Try a swap size to see how much it could move the price, then share the verdict with anyone.

---

## Key Consumer Features

1. **Instant Pre-Swap Token Safety Checker**
   - Paste any Solana SPL or Token-2022 mint address (or search by name/symbol via CoinGecko).
   - **6 Plain-Language Safety Checks:**
     1. **Mint & Freeze Authority (Solana RPC):** Verifies `mintAuthority`, `freezeAuthority`, and dangerous Token-2022 extensions (`permanentDelegate`, `nonTransferable`) directly on-chain.
     2. **Liquidity Depth (CoinGecko Onchain):** Flags thin pools (`<$50K`) and critical rug-pull liquidity (`<$10K`).
     3. **Pool Age & Longevity (CoinGecko Onchain):** Highlights brand-new launches (`<24h` / `<7d`) vs battle-tested pools.
     4. **Holder Distribution (CoinGecko Onchain):** Visualizes Top 10 / 11–20 / 21–40 / Rest holder concentration and total holder count.
     5. **Buy vs Sell Pressure (CoinGecko Onchain):** Breaks down 1h and 24h buy-vs-sell transaction ratios and unique traders.
     6. **CoinGecko Trust & GT Score:** Combines CoinGecko main catalog verification with CoinGecko's GT Score.
   - **Trade-Size Impact Simulator.** Try $100, $500, $2,500, $10,000, or your own USD amount. See the estimated price impact, how much of the pool your swap represents, and guidance on whether to try a smaller amount. The estimate uses the top pool’s reported liquidity when available and total reported liquidity as a fallback. Check the live Jupiter quote for routing and fees.
   - **Shareable verdicts.** Use **Copy Shareable Verdict Link** to send a `/?mint=<mint>` link that opens a fresh report for that token. Use `?tab=checker`, `?tab=wallet`, or `?tab=blink` to open a specific tab. Combine the parameters with `&` to open Blink for a particular mint.
   - **Jupiter swap guardrail.** High-risk verdicts show a confirmation with the flagged risks before opening Jupiter.
   - **On-Chain Safety Receipt:** Connect Phantom or Solflare to sign a real Solana Memo Program attestation recording the safety score on-chain.

2. **Live Trending Long-Tail Solana Pools Strip**
   - Streams live trending Solana pools from CoinGecko Onchain API with quick risk badges (`LOW`, `MEDIUM`, `HIGH`) for one-click auditing.

3. **Solana Wallet Risk X-Ray**
   - Connects to the user's Solana wallet (or scans any pasted public address) via Solana RPC (`SPL Token` + `Token-2022`).
   - Enriches all held mints in a **single batched CoinGecko `/networks/solana/tokens/multi/{mints}` request** and computes an overall Wallet Health Score.

4. **Solana Actions v2 / Blink Unfurler (`/actions.json` & `/api/actions/check`)**
   - Full Solana Actions v2.1.3 endpoint (`GET` & `POST`) with CORS headers.
   - Shareable on X (Twitter) or Dialect (`dial.to`), letting any user check a Solana mint or sign a Memo safety attestation directly inside a Blink card.

5. **Agent discovery (`/llms.txt`)**
   - A plain-text guide to the six checks, token and wallet reports, trending data, and Solana Actions endpoints.

---

## Architecture

```text
User Browser / Phantom / Solflare / Dialect Blink
   │
   ├──► Next.js App Router UI (Pre-Swap Checker | Wallet X-Ray | Blink Preview)
   │
   └──► Next.js API Routes (TTL Cached)
           ├── /api/token/[mint]      ──► CoinGecko Onchain (/tokens/{mint}?include=top_pools, /info, /ohlcv)
           │                          ──► Solana Mainnet RPC (getParsedAccountInfo: Mint/Freeze/Token-2022)
           ├── /api/trending          ──► CoinGecko Onchain (/networks/solana/trending_pools)
           ├── /api/search?q=         ──► CoinGecko Onchain (/search/pools?network=solana)
           ├── /api/wallet/[address]  ──► Solana RPC (getParsedTokenAccountsByOwner)
           │                          ──► CoinGecko Onchain (/networks/solana/tokens/multi/{mints})
           └── /api/actions/check     ──► Solana Actions v2 GET metadata + POST Memo Program Tx
```

---

## CoinGecko API Endpoints Used

TailGuard supports **CoinGecko Pro / Analyst API** (`pro-api.coingecko.com/api/v3/onchain` with `x-cg-pro-api-key`), **CoinGecko Demo API** (`api.coingecko.com/api/v3/onchain` with `x-cg-demo-api-key`), and seamlessly falls back to **CoinGecko's public Onchain API** (`api.geckoterminal.com/api/v2`) when no key is configured:

- `GET /networks/solana/tokens/{address}?include=top_pools`
- `GET /networks/solana/tokens/{address}/info`
- `GET /networks/solana/pools/{pool_address}/ohlcv/hour?aggregate=1&limit=24`
- `GET /networks/solana/trending_pools?include=base_token&page=1`
- `GET /search/pools?query={query}&network=solana&include=base_token`
- `GET /networks/solana/tokens/multi/{addresses}`

---

## Local Setup & Run Instructions

### Prerequisites
- Node.js `>= 20` (tested on `v22.8.0`)
- npm `>= 10`

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Optional: Add your CoinGecko Analyst/Pro or Demo API key in `.env.local` (leave blank to run immediately on the public CoinGecko Onchain API fallback):
```env
COINGECKO_API_KEY=your_key_here
COINGECKO_API_TIER=pro
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### 4. Production Build
```bash
npm run build
npm run start
```

### 5. Verify Locally

```bash
npx tsc --noEmit
npm test
npm run build
```

The **35+ offline tests** cover scoring boundaries, Token-2022 controls, swap impact across thin and deep pools, and mint format validation. They run with Node’s built-in test runner without a wallet, API key, or network calls.

---

## Security & Privacy
- All CoinGecko API keys are strictly server-side (`process.env.COINGECKO_API_KEY` is never exposed to the browser).
- `.env.local` and `.env` are excluded via `.gitignore`.
- No private keys are stored or requested; all transactions are returned unsigned for the user's own Solana wallet to review and sign.

---

Data attribution. [Powered by CoinGecko API](https://www.coingecko.com/en/api)
