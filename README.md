# OrbitRupiah

**See exactly what your rupiah becomes on Stellar — before anyone sends.**

Indonesians move money across borders every day, but the exchange rate they
actually get is a black box. OrbitRupiah opens the box: it prices an
IDR → XLM → USDC corridor with live data, shows every leg of the math, and
flags when an on-chain quote drifts from the market instead of silently
trusting it.

Built for **Stellar Hacks: Full Orbit** (Dec 2026). Execution proof runs on
**Stellar testnet**; the comparison rate is a **read-only mainnet** Horizon
path quote — no real funds move from this app.

![OrbitRupiah demo](screenshot.png)

## What it does

1. **Live corridor quote** — enter an IDR amount; get the CoinGecko reference
   rates (XLM/IDR, USDC/IDR), the converted XLM leg, a real Horizon
   strict-send path quote (XLM → USDC), the DEX order-book implied rate, the
   market-reference value, the deviation between them with a sanity flag, and
   the network fee in rupiah.
2. **Account checker** — paste any Stellar account ID, load balances and
   trustlines live from Horizon.
3. **Receipt verifier** — paste a transaction hash, verify status, ledger,
   fee, memo and operations on Horizon.
4. **Mainnet rate, testnet proof** — every quote shows the real mainnet
   XLM → Circle USDC path rate (read-only) next to the testnet quote, so the
   sanity flag is proven useful instead of hiding testnet drift.
5. **SEP-7 pay link** — turn a quote into a `web+stellar:pay` link the sender
   reviews and signs in their own wallet.
6. **Agent quote API + MCP tool** — `GET /api/quote?idr=500000` returns the
   corridor math as JSON with a send/hold recommendation, and
   `npm run mcp` exposes the same quote as an MCP tool
   (`quote_idr_corridor`) for AI agents pricing a corridor before paying
   (Stellar's 2026 agent-payments track).

## Proof it runs (testnet receipts)

Demo accounts and transactions are in [`receipts.json`](receipts.json) and
shown in the app. Highlights:

- Path payment (50 XLM → 117.5041586 USDC):
  `b55696e00184cbd0659a87783d61dfd01557c9a5d0a8156349ed9295a27e9e22`
  ([stellar.expert](https://stellar.expert/explorer/testnet/tx/b55696e00184cbd0659a87783d61dfd01557c9a5d0a8156349ed9295a27e9e22))
- Memo payment anchoring an IDR quote:
  `4426eb29815112e8d937906410938eca42ad6c95e06de7dd89174db1c73a4e13`
- Sender: `GCAW767E4VNFK5EK5REOWBUAO7D4ZMFLVXQLKBN7PZS6LA2ATYMFUA7E`
- Receiver: `GCBXKQ4LWO46AODB5M5TAXKFQQHI4PSIKAPPBU6IS7N4M7SNVMXVDA2C`
  (holds the USDC from the path payment)

No Soroban contract is required by the hackathon rules — contract IDs **or**
transaction hashes verify the Stellar integration; we provide hashes.

## How to run

Requires Node.js 20+.

```bash
npm install
npm start          # app + quote API at http://localhost:8787
npm test           # live quote math + on-chain receipt checks
npm run demo       # re-run the testnet demo transactions (Friendbot-funded)
npm run mcp        # MCP stdio server exposing quote_idr_corridor
```

No environment variables, no secrets, no API keys. `npm run demo` creates
local testnet keypairs in `.demo-keys.json` (gitignored, mode 0600) and funds
them via Friendbot. On a normal network the `NODE_USE_ENV_PROXY=1` prefix in
the npm scripts is a no-op.

The frontend also works as a static page (GitLab Pages via `.gitlab-ci.yml`):
it falls back to calling CoinGecko and Horizon (testnet + mainnet read-only)
directly from the browser. `receipts.json` ships next to it.

## Honest limits

- The IDR leg uses a public reference rate; there is no IDR anchor on/off-ramp
  integration yet. That is the roadmap, not a hidden mock.
- Testnet liquidity prices far from mainnet (the demo path quote deviates
  strongly from market). OrbitRupiah surfaces that deviation as a warning
  and shows the real mainnet rate beside it — the transparency layer is the
  product.
- Who it is for first: Indonesian freelancers paid in USD and migrant-worker
  families receiving remittances, who today cannot see the rate they get
  until after the money lands.
- USDC here is Circle's testnet asset
  (`GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`).

## Roadmap

- IDR anchor integration (SEP-24) for real cash-in/cash-out
- Mainnet quotes with slippage-bounded path payments from the UI
- SEP-7 payment links so a quote becomes a payable request
- x402-gated premium quotes for agents

## Tech

Vanilla HTML/JS frontend, dependency-light Node server,
`@stellar/stellar-sdk` for transaction building/signing, Horizon testnet API,
CoinGecko reference rates. MIT licensed.
