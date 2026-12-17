#!/usr/bin/env node
// OrbitRupiah MCP server (stdio, zero dependencies).
// Exposes one tool: quote_idr_corridor — price an IDR -> XLM -> USDC corridor
// with live reference rates, a Horizon testnet path quote, a mainnet
// read-only comparison, and a send/hold recommendation from the sanity flag.
// Run: npm run mcp   (speak JSON-RPC 2.0, one message per line)
import { createInterface } from "node:readline";
import { corridorQuote } from "./server.mjs";

const TOOLS = [{
  name: "quote_idr_corridor",
  description: "Quote an Indonesian rupiah -> XLM -> USDC corridor on Stellar. Returns reference rates, testnet path quote, mainnet read-only path quote, deviation vs market, sanity flag, and a send/hold recommendation. No funds move.",
  inputSchema: {
    type: "object",
    properties: { idr: { type: "number", description: "Amount in Indonesian rupiah (1000..1e12)" } },
    required: ["idr"],
  },
}];

function send(obj) { process.stdout.write(JSON.stringify(obj) + "\n"); }

const rl = createInterface({ input: process.stdin });
rl.on("line", async (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (method === "initialize") {
    return send({ jsonrpc: "2.0", id, result: {
      protocolVersion: params?.protocolVersion || "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "orbitrupiah", version: "0.2.0" },
    }});
  }
  if (method === "tools/list") return send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
  if (method === "tools/call") {
    try {
      if (params?.name !== "quote_idr_corridor") throw new Error(`unknown tool ${params?.name}`);
      const idr = Number(params.arguments?.idr);
      if (!Number.isFinite(idr) || idr < 1000 || idr > 1e12) throw new Error("idr must be 1000..1e12");
      const quote = await corridorQuote(idr);
      return send({ jsonrpc: "2.0", id, result: {
        content: [{ type: "text", text: JSON.stringify(quote, null, 2) }],
      }});
    } catch (e) {
      return send({ jsonrpc: "2.0", id, result: {
        content: [{ type: "text", text: `Error: ${e.message}` }], isError: true,
      }});
    }
  }
  if (id !== undefined) send({ jsonrpc: "2.0", id, error: { code: -32601, message: `method not found: ${method}` } });
});
