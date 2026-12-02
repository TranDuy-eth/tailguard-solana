# Superteam Earn Submission Kit — TailGuard

Copy and paste the fields below into the **Long Tail: A CoinGecko API Hackathon on Solana** submission form on Superteam Earn.

---

### Project Name
**TailGuard — Plain-Language Solana Pre-Swap Token Safety Checker & Blink**

### Track
**Consumer Apps** (with CoinGecko Data)

### One-Line Tagline
A zero-jargon Solana token safety checker, wallet risk X-ray, and Solana Blink that translates CoinGecko Onchain data and Solana RPC checks into plain-English verdicts before you swap.

---

### Full Description (Copy-Paste Ready)

**The Problem:**
Every day, new Solana traders lose funds to hidden Freeze Authorities, brand-new liquidity pools under $10K, concentrated whale wallets, and active insider sell-offs. Existing tools either show raw JSON explorers or overwhelming pro-trader terminals full of jargon.

**What TailGuard Does:**
TailGuard is a consumer-first pre-swap safety companion for Solana that answers one simple question in plain English: **"Is this token safe to swap right now?"**

1. **Pre-Swap Safety Checker (0–100 Score + Plain-Language Verdict):**
   - Combines **Solana Mainnet RPC** (`getParsedAccountInfo` checking `SPL Token` and `Token-2022` `mintAuthority`, `freezeAuthority`, `permanentDelegate`, and `nonTransferable` flags) with **CoinGecko Onchain API** metrics (pool reserves, pool age, holder distribution, 1h/24h buy-vs-sell order flow, OHLCV price action, and CoinGecko GT Score).
   - Blocks accidental swaps into `HIGH_RISK` tokens with an explicit Jupiter Swap guardrail confirmation modal.
   - Lets connected Phantom/Solflare users sign an on-chain **Solana Memo Program** safety receipt.

2. **Live Trending Long-Tail Solana Pools:**
   - Streams trending Solana tokens directly from CoinGecko Onchain with instant risk badges (`LOW`, `MEDIUM`, `HIGH`) so everyday users can audit viral tokens in one click.

3. **Solana Wallet Risk X-Ray:**
   - Scans any Solana wallet's SPL & Token-2022 holdings via RPC and enriches up to 20 tokens in **one batched CoinGecko `/tokens/multi` call**, highlighting risky holdings and calculating an overall Wallet Health Score.

4. **Solana Actions v2 / Blink (`/actions.json` & `/api/actions/check`):**
   - Full Solana Actions v2.1.3 implementation allowing anyone to unfurl TailGuard safety verdicts on X (Twitter) or Dialect, inspect any custom Solana mint inside the Blink, and sign an on-chain safety attestation.

---

### CoinGecko API Endpoints Used
- `GET /networks/solana/tokens/{address}?include=top_pools`
- `GET /networks/solana/tokens/{address}/info`
- `GET /networks/solana/pools/{pool_address}/ohlcv/hour?aggregate=1&limit=24`
- `GET /networks/solana/trending_pools?include=base_token&page=1`
- `GET /search/pools?query={query}&network=solana&include=base_token`
- `GET /networks/solana/tokens/multi/{addresses}`

Supports `pro-api.coingecko.com/api/v3/onchain` (`x-cg-pro-api-key` for Analyst/Pro plans), `api.coingecko.com/api/v3/onchain` (`x-cg-demo-api-key`), and CoinGecko's public Onchain API fallback.

---

### Final Checklist Before Clicking Submit (Before Dec 15, 2026)
- [ ] **CoinGecko Analyst API Access Form** (if you haven't submitted yet, submit before **Dec 12, 2026 23:59 UTC** on the Superteam Earn listing page).
- [ ] **GitHub Repository URL:** Push this folder to a public GitHub repo (`git remote add origin ... && git push -u origin main`) and paste the URL.
- [ ] **Live App URL (Vercel):** Import the GitHub repo into Vercel (free), optionally add `COINGECKO_API_KEY` + `COINGECKO_API_TIER=pro` in Vercel Environment Variables, deploy, and paste the live URL.
- [ ] **3-Minute Demo Video URL:** Upload `demo/tailguard-demo.mp4` to YouTube (Unlisted/Public) or Loom and paste the video link.
