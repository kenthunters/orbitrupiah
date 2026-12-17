// OrbitRupiah server: static app + agent quote API. No dependencies.
//   node server.mjs            -> http://localhost:8787
//   GET /api/quote?idr=500000  -> JSON corridor quote (CoinGecko reference,
//                                 Horizon testnet path, mainnet read-only path)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8787;
const HORIZON = "https://horizon-testnet.stellar.org";
const HORIZON_MAINNET = "https://horizon.stellar.org";
const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"; // testnet
const USDC_ISSUER_MAINNET = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN"; // Circle, mainnet
const MIME = { ".html": "text/html", ".json": "application/json", ".png": "image/png" };
const STATIC_OK = new Set(["index.html", "receipts.json", "screenshot.png"]);

export function sanityFlag(deviationPct) {
  return Math.abs(deviationPct) <= 5 ? "within_tolerance" : "drift_warning";
}

async function pathQuote(horizon, issuer, xlm) {
  const paths = await (await fetch(
    `${horizon}/paths/strict-send?source_asset_type=native&source_amount=${xlm.toFixed(7)}&destination_assets=USDC:${issuer}`,
  )).json();
  const best = paths._embedded?.records?.[0];
  if (!best) throw new Error("no XLM->USDC path");
  return best;
}

export async function corridorQuote(idr) {
  const cgRes = await fetch(
    "https://api.coingecko.com/api/v3/simple/price?ids=stellar,usd-coin&vs_currencies=idr",
  );
  if (!cgRes.ok) throw new Error(`CoinGecko reference rates unavailable (HTTP ${cgRes.status}) — retry in a minute`);
  const cg = await cgRes.json();
  const xlmIdr = cg.stellar?.idr;
  const usdcIdr = cg["usd-coin"]?.idr;
  if (!xlmIdr || !usdcIdr) throw new Error("CoinGecko reference rates unavailable — retry in a minute");
  const xlm = idr / xlmIdr;
  const marketUsdc = idr / usdcIdr;

  const best = await pathQuote(HORIZON, USDC_ISSUER, xlm);
  const book = await (await fetch(
    `${HORIZON}/order_book?selling_asset_type=native&buying_asset_type=credit_alphanum4&buying_asset_code=USDC&buying_asset_issuer=${USDC_ISSUER}&limit=1`,
  )).json();
  const bestBid = book.bids?.[0] ? Number(book.bids[0].price) : null; // USDC per XLM
  const receiveUsdc = Number(best.destination_amount);
  const deviationPct = ((receiveUsdc - marketUsdc) / marketUsdc) * 100;

  // Mainnet read-only comparison: real market rate, no funds move.
  let mainnet = null;
  try {
    const mb = await pathQuote(HORIZON_MAINNET, USDC_ISSUER_MAINNET, xlm);
    const mReceive = Number(mb.destination_amount);
    const mDev = ((mReceive - marketUsdc) / marketUsdc) * 100;
    mainnet = {
      path_quote_usdc: mReceive,
      deviation_pct: Number(mDev.toFixed(2)),
      sanity: sanityFlag(mDev),
      note: "read-only Horizon mainnet path quote (Circle USDC) — no funds move",
    };
  } catch { /* mainnet comparison is best-effort, never sinks the quote */ }

  const sanity = sanityFlag(deviationPct) === "within_tolerance"
    ? "within_tolerance" : "drift_warning_testnet_liquidity";
  return {
    corridor: "IDR -> XLM -> USDC (Stellar)",
    input_idr: idr,
    reference: { xlm_idr: xlmIdr, usdc_idr: usdcIdr, source: "CoinGecko" },
    converted_xlm: Number(xlm.toFixed(7)),
    path_quote_usdc: receiveUsdc,
    order_book: bestBid ? { best_bid_usdc_per_xlm: bestBid, implied_usdc: Number((xlm * bestBid).toFixed(7)) } : null,
    market_reference_usdc: Number(marketUsdc.toFixed(7)),
    deviation_pct: Number(deviationPct.toFixed(2)),
    sanity,
    mainnet,
    recommendation: mainnet && mainnet.sanity === "within_tolerance"
      ? "send_at_mainnet_rate" : "hold_quote_drifts_from_market",
    network_fee_xlm: 0.00001,
    network_fee_idr: Number((0.00001 * xlmIdr).toFixed(4)),
    path_hops: best.path.map((p) => p.asset_code || "XLM"),
    quoted_at: new Date().toISOString(),
  };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const json = (code, obj) => {
    res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*" });
    res.end(JSON.stringify(obj, null, 2));
  };
  try {
    if (url.pathname === "/api/quote") {
      const idr = Number(url.searchParams.get("idr") || 500000);
      if (!Number.isFinite(idr) || idr < 1000 || idr > 1e12)
        return json(400, { error: "idr must be a number between 1000 and 1000000000000" });
      return json(200, await corridorQuote(idr));
    }
    if (url.pathname === "/api/account" || url.pathname === "/api/tx") {
      const id = url.searchParams.get("id") || "";
      if (!/^[A-Za-z0-9]{56,64}$/.test(id)) return json(400, { error: "invalid id" });
      const path = url.pathname === "/api/account" ? `/accounts/${id}` : `/transactions/${id}`;
      const upstream = await fetch(`${HORIZON}${path}`);
      const body = await upstream.text();
      let operations = null;
      if (url.pathname === "/api/tx" && upstream.ok) {
        operations = await (await fetch(`${HORIZON}/transactions/${id}/operations`)).json();
      }
      res.writeHead(upstream.status, { "content-type": "application/json", "access-control-allow-origin": "*" });
      return res.end(operations ? JSON.stringify({ tx: JSON.parse(body), operations }) : body);
    }
    const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (!STATIC_OK.has(file)) return json(404, { error: "not found" });
    const body = await readFile(join(HERE, file));
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch (e) {
    return json(502, { error: e.message });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`OrbitRupiah at http://localhost:${PORT}`));
}
