import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { fetchGoogleNewsRss } from "../lib/yahoo.js";

export default defineTool({
  description: prompt`
    Search recent headlines for Indian IPOs (upcoming, open, or newly listed).
    Use when the owner asks for IPO recommendations, multi-IPO ranking, or an IPO landscape scan.
    Does not invent GMP, subscription, or allotment figures — only returns news items found.
  `,
  effect: "read",
  inputSchema: z.object({
    focus: z
      .string()
      .optional()
      .describe(
        "Optional sector, company, or comma-separated IPO names to focus on",
      ),
    limit: z.number().int().min(1).max(20).default(12),
  }),
  async execute({ focus, limit }) {
    const base = focus?.trim()
      ? `India IPO ${focus.trim()}`
      : "India IPO upcoming OR open OR listed";
    const queries = [
      base,
      "NSE IPO India this week",
      focus?.trim()
        ? `${focus.trim()} IPO India GMP OR subscription`
        : "India IPO GMP subscription",
    ];

    const seen = new Set<string>();
    const items: Awaited<ReturnType<typeof fetchGoogleNewsRss>> = [];
    const warnings: string[] = [];

    for (const q of queries) {
      try {
        const batch = await fetchGoogleNewsRss(q, limit);
        for (const item of batch) {
          const key = item.title.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          items.push(item);
          if (items.length >= limit) break;
        }
      } catch (err) {
        warnings.push(
          `${q}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      if (items.length >= limit) break;
    }

    return {
      ok: items.length > 0,
      focus: focus ?? null,
      itemCount: items.length,
      items: items.slice(0, limit),
      warnings,
      note: "Treat GMP/subscription mentions in headlines as unverified until confirmed from a primary source.",
    };
  },
});
