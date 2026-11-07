import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  looksLikeSymbol,
  resolveHolding,
} from "../lib/holdings.js";
import {
  fetchGoogleNewsRss,
  fetchStockPerformance,
  fetchSymbolNews,
} from "../lib/yahoo.js";

export default defineTool({
  description: prompt`
    Research a company the owner is considering (e.g. from someone's recommendation).
    Returns listing status, recent performance if listed, and recent news for market-share / plans context.
    Prefer this when they paste a company name and want a diligence pass.
  `,
  effect: "read",
  inputSchema: z.object({
    company: z.string().min(1).describe("Company name or ticker"),
    range: z
      .enum(["1mo", "3mo", "6mo", "1y", "2y", "5y", "ytd", "max"])
      .default("1y"),
    newsLimit: z.number().int().min(1).max(15).default(8),
  }),
  async execute({ company, range, newsLimit }) {
    const holding = resolveHolding(company);
    const label = holding?.label ?? company.trim();

    let performance: Awaited<ReturnType<typeof fetchStockPerformance>> | null =
      null;
    const performanceErrors: string[] = [];

    if (holding?.listed === false) {
      // skip chart
    } else {
      const symbols =
        holding?.symbols?.length
          ? holding.symbols
          : looksLikeSymbol(company)
            ? [company.trim().toUpperCase()]
            : [
                `${company.trim().toUpperCase().replace(/\s+/g, "")}.NS`,
                `${company.trim().toUpperCase().replace(/\s+/g, "")}.BO`,
              ];

      for (const symbol of symbols) {
        try {
          performance = await fetchStockPerformance({ symbol, range });
          break;
        } catch (err) {
          performanceErrors.push(
            `${symbol}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }

    const newsQuery = `${label} India market share OR IPO OR business OR expansion`;
    const symbolNews =
      performance?.symbol
        ? await fetchSymbolNews(performance.symbol, newsLimit).catch(() => [])
        : [];
    const rssNews = await fetchGoogleNewsRss(newsQuery, newsLimit).catch(
      (err: unknown) => ({
        error: err instanceof Error ? err.message : String(err),
        items: [] as Awaited<ReturnType<typeof fetchGoogleNewsRss>>,
      }),
    );
    const rssItems = Array.isArray(rssNews) ? rssNews : rssNews.items;
    const rssError = Array.isArray(rssNews) ? null : rssNews.error;

    const seen = new Set<string>();
    const news = [...symbolNews, ...rssItems]
      .filter((item) => {
        const key = item.title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, newsLimit);

    return {
      ok: true as const,
      label,
      listedHint: holding?.listed ?? (performance ? true : null),
      notes: holding?.notes ?? null,
      performance,
      performanceErrors,
      newsQuery,
      news,
      warnings: rssError ? [rssError] : [],
    };
  },
});
