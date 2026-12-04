import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { buildFnoMorningBrief } from "../lib/fno-morning.js";

export default defineTool({
  description: prompt`
    Build the weekday F&O morning brief for an index (default NIFTY):
    ATM Call/Put open LTPs, PCR/max-pain/walls, historical open→close
    EOD estimate + band, and a 0–100 confidence score.
  `,
  effect: "read",
  inputSchema: z.object({
    symbol: z.string().min(1).max(32).default("NIFTY"),
  }),
  async execute({ symbol }) {
    const brief = await buildFnoMorningBrief({ symbol });
    return { ok: true as const, brief };
  },
});
