import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { fetchFnoChainSummary } from "../lib/nse-fno.js";

export default defineTool({
  description: prompt`
    Fetch NSE F&O option-chain summary for an index or equity
    (NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY, or stock symbol).
    Returns spot, PCR, max pain, OI walls, ATM strike, and near-ATM rows.
  `,
  effect: "read",
  inputSchema: z.object({
    symbol: z.string().min(1).max(32).default("NIFTY"),
    expiry: z.string().optional(),
    nearAtmCount: z.number().int().min(3).max(21).default(7),
  }),
  async execute(input) {
    try {
      const summary = await fetchFnoChainSummary(input);
      return { ok: true as const, summary };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  },
});
