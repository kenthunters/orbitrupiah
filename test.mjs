// Smoke tests: live quote math + receipts on-chain. Run: npm test
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { corridorQuote, sanityFlag } from "./server.mjs";
assert(sanityFlag(0)==="within_tolerance" && sanityFlag(5)==="within_tolerance" && sanityFlag(1896)==="drift_warning", "sanity flag offline");
console.log("sanity offline ok");

const q = await corridorQuote(500000);
assert(q.input_idr === 500000);
assert(q.converted_xlm > 0, "converted XLM positive");
assert(q.path_quote_usdc > 0, "path quote positive");
assert(Math.abs(q.converted_xlm * q.reference.xlm_idr - 500000) < 1, "IDR->XLM math consistent");
assert(["within_tolerance", "drift_warning_testnet_liquidity"].includes(q.sanity));
assert(q.mainnet && q.mainnet.path_quote_usdc > 0, "mainnet read-only quote present");
assert(Math.abs(q.mainnet.deviation_pct) < 5, "mainnet quote near market");
console.log("quote ok:", JSON.stringify(q));

const receipts = JSON.parse(readFileSync(new URL("./receipts.json", import.meta.url), "utf8"));
for (const [name, hash] of Object.entries(receipts.txs)) {
  const res = await fetch(`https://horizon-testnet.stellar.org/transactions/${hash}`);
  assert(res.ok, `${name} tx exists on Horizon`);
  const tx = await res.json();
  assert(tx.successful, `${name} tx successful`);
  console.log(`tx ${name} ok ledger=${tx.ledger}`);
}
console.log("ALL TESTS PASS");
