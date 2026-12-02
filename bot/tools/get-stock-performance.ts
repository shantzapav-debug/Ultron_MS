import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { resolveHolding } from "../lib/holdings.js";
import { candidateSymbols } from "../lib/symbols.js";
import { fetchStockPerformance } from "../lib/yahoo.js";

export default defineTool({
  description: prompt`
    Fetch recent stock performance for a holding alias or ticker
    (India .NS/.BO or global symbols like NVDA, AAPL).
    Prefer this for VI / IDEA / MoneyView / Nvidia price, return, and drawdown facts.
    Resolves known aliases first; pass an explicit Yahoo symbol when needed.
  `,
  effect: "read",
  inputSchema: z.object({
    query: z
      .string()
      .min(1)
      .describe("Holding name or Yahoo symbol, e.g. VI, NVDA, IDEA.NS"),
    range: z
      .enum(["1mo", "3mo", "6mo", "1y", "2y", "5y", "ytd", "max"])
      .default("3mo"),
    interval: z.enum(["1d", "1wk", "1mo"]).default("1d"),
  }),
  async execute({ query, range, interval }) {
    const holding = resolveHolding(query);
    if (holding && !holding.listed) {
      return {
        ok: false as const,
        listed: false,
        label: holding.label,
        notes: holding.notes,
        query,
      };
    }

    const symbols = candidateSymbols(query);

    const errors: string[] = [];
    for (const symbol of symbols) {
      try {
        const performance = await fetchStockPerformance({
          symbol,
          range,
          interval,
        });
        return {
          ok: true as const,
          listed: true,
          label: holding?.label ?? performance.shortName ?? symbol,
          notes: holding?.notes ?? null,
          performance,
        };
      } catch (err) {
        errors.push(
          `${symbol}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return {
      ok: false as const,
      listed: holding?.listed ?? null,
      label: holding?.label ?? query,
      notes: holding?.notes ?? "Could not load chart data for any candidate symbol.",
      query,
      triedSymbols: symbols,
      errors,
    };
  },
});
