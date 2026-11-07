import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { resolveHolding } from "../lib/holdings.js";
import { fetchGoogleNewsRss, fetchSymbolNews } from "../lib/yahoo.js";

export default defineTool({
  description: prompt`
    Search recent market and company news for a holding.
    Use for catalysts, regulatory moves, competition, and market-share context.
    Prefer this before guessing from memory.
  `,
  effect: "read",
  inputSchema: z.object({
    query: z
      .string()
      .min(1)
      .describe("Holding name, ticker, or free-text news query"),
    limit: z.number().int().min(1).max(15).default(8),
  }),
  async execute({ query, limit }) {
    const holding = resolveHolding(query);
    const label = holding?.label ?? query;
    const newsQuery = holding
      ? `${holding.label} India`
      : query;

    const symbolNews =
      holding?.listed && holding.symbols[0]
        ? await fetchSymbolNews(holding.symbols[0]!, limit).catch(() => [])
        : [];

    const rssNews = await fetchGoogleNewsRss(newsQuery, limit).catch(
      (err: unknown) => ({
        error: err instanceof Error ? err.message : String(err),
        items: [] as Awaited<ReturnType<typeof fetchGoogleNewsRss>>,
      }),
    );

    const rssItems = Array.isArray(rssNews) ? rssNews : rssNews.items;
    const rssError = Array.isArray(rssNews) ? null : rssNews.error;

    const seen = new Set<string>();
    const items = [...symbolNews, ...rssItems].filter((item) => {
      const key = item.title.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, limit);

    return {
      ok: items.length > 0,
      label,
      listed: holding?.listed ?? null,
      notes: holding?.notes ?? null,
      query: newsQuery,
      itemCount: items.length,
      items,
      warnings: rssError ? [rssError] : [],
    };
  },
});
