const discovery = `# TailGuard

> TailGuard gives Solana traders a 0–100 pre-swap token safety score, a plain-language verdict, and a trade-size simulator for estimating pool depth share and price impact.

## Six safety checks

1. Mint and freeze authority, including Token-2022 permanent delegate and non-transferable extensions, from Solana RPC.
2. Liquidity depth across Solana DEX pools.
3. Age of the top trading pool.
4. Holder count and concentration in the top 10 addresses.
5. Buy and sell pressure over 1 and 24 hours, plus sharp 24-hour price drops.
6. CoinGecko catalog listing and GT Score.

## API and app links

- [Token safety report](/api/token/{mint}) — GET returns the score, verdict, six checks, pool metrics, and authority details for a Solana mint.
- [Wallet risk report](/api/wallet/{address}) — GET returns token risk and a wallet health score for a public Solana address.
- [Trending tokens](/api/trending) — GET lists trending Solana tokens with risk badges and the data tier.
- [Solana Action](/api/actions/check?mint={mint}) — GET returns Blink metadata and a verdict. POST with an account public key returns an unsigned Memo receipt transaction for wallet review and signing.
- [Actions manifest](/actions.json) — GET returns Solana Actions routing rules.
- [Shareable verdict](/?mint={mint}) — Opens the checker for a Solana mint. Use ?tab=checker, ?tab=wallet, or ?tab=blink to open a specific tab.

[Powered by CoinGecko API](https://www.coingecko.com/en/api)
`;

export const dynamic = 'force-static';

export function GET(): Response {
  return new Response(discovery, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
