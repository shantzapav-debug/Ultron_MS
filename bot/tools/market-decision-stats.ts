import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  ipoListingScenarios,
  loadMoveStats,
  optionReachFromBars,
} from "../lib/market-stats.js";
import { fetchStockPerformance } from "../lib/yahoo.js";

export default defineTool({
  description: prompt`
    Build a multi-market statistical decision pack: historical move percentiles
    for Nifty / a name, optional OTM option reach probability, IPO listing
    scenario band from GMP+subscription, and cross-market tape (e.g. JKTYRE,
    USDINR, India VIX when available). Evidence only — not advice.
  `,
  effect: "read",
  inputSchema: z.object({
    focusYahooSymbol: z
      .string()
      .default("^NSEI")
      .describe("Primary chart symbol, e.g. ^NSEI or JKTYRE.NS"),
    crossMarketSymbols: z
      .array(z.string())
      .default(["JKTYRE.NS", "USDINR=X", "^VIX"])
      .describe("Extra Yahoo symbols for cross-impact"),
    option: z
      .object({
        strike: z.number(),
        side: z.enum(["CE", "PE"]).default("CE"),
        daysToExpiry: z.number().int().min(1).max(60),
        spot: z.number().optional(),
      })
      .optional(),
    ipo: z
      .object({
        issuePrice: z.number(),
        gmp: z.number().nullable().optional(),
        subscriptionTimes: z.number().nullable().optional(),
      })
      .optional(),
    horizons: z.array(z.number().int().min(1).max(60)).default([1, 3, 5, 10]),
  }),
  async execute({
    focusYahooSymbol,
    crossMarketSymbols,
    option,
    ipo,
    horizons,
  }) {
    const focus = await loadMoveStats({
      yahooSymbol: focusYahooSymbol,
      range: "1y",
      horizons,
    });

    type CrossRow = {
      symbol: string;
      price: number | null;
      returnPct3mo: number | null;
      maxDrawdownPct: number | null;
      high: number | null;
      low: number | null;
      error: string | null;
    };
    const cross: CrossRow[] = [];
    for (const sym of crossMarketSymbols) {
      try {
        const p = await fetchStockPerformance({
          symbol: sym,
          range: "3mo",
          interval: "1d",
        });
        cross.push({
          symbol: p.symbol,
          price: p.regularMarketPrice,
          returnPct3mo: p.returnPct,
          maxDrawdownPct: p.maxDrawdownPct,
          high: p.high,
          low: p.low,
          error: null,
        });
      } catch (err) {
        cross.push({
          symbol: sym,
          price: null,
          returnPct3mo: null,
          maxDrawdownPct: null,
          high: null,
          low: null,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    let reach = null;
    if (option && focus.bars.length) {
      const spot =
        option.spot ??
        focus.bars[focus.bars.length - 1]?.close ??
        null;
      if (spot != null) {
        reach = optionReachFromBars(focus.bars, {
          spot,
          strike: option.strike,
          side: option.side,
          daysToExpiry: option.daysToExpiry,
        });
      }
    }

    const listing =
      ipo != null
        ? ipoListingScenarios({
            issuePrice: ipo.issuePrice,
            gmp: ipo.gmp ?? null,
            subscriptionTimes: ipo.subscriptionTimes ?? null,
          })
        : null;

    return {
      ok: true as const,
      asOf: new Date().toISOString(),
      focusYahooSymbol,
      focusError: focus.error,
      moveStats: focus.byHorizon,
      optionReach: reach,
      ipoListingScenarios: listing,
      crossMarket: cross,
      methodNotes: [
        "Move stats: rolling close-to-close % over 1y bars; percentiles are sample quantiles.",
        "Option reach: empirical hit-rate of historical N-day moves + normal approx with hist vol (zero drift) — not full Black-Scholes.",
        "IPO band: GMP haircut + soft subscription bump; GMP is unofficial.",
        "Cross-market: 3mo return/drawdown only — correlation is qualitative unless computed separately.",
      ],
    };
  },
});
