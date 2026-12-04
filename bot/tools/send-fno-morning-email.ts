import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  buildFnoMorningHtml,
  buildFnoMorningSubject,
  buildFnoMorningText,
} from "../lib/email-fno-morning.js";
import { buildFnoMorningBrief } from "../lib/fno-morning.js";
import { sendSmtpEmail } from "../lib/smtp.js";

export default defineTool({
  description: prompt`
    Build the F&O morning brief and email it (HTML) to all EMAIL_TO recipients.
    Use for the weekday morning schedule or an on-demand send.
    Decision frames only — not advice.
  `,
  effect: "write",
  inputSchema: z.object({
    symbol: z.string().min(1).max(32).default("NIFTY"),
    subject: z.string().min(3).max(200).optional(),
  }),
  dryRunResult: ({ symbol, subject }) => ({
    ok: true,
    dryRun: true,
    symbol,
    subject: subject ?? `F&O morning — ${symbol}`,
  }),
  async execute({ symbol, subject }, ctx) {
    if (ctx.session.purpose === "eval") {
      return {
        ok: true as const,
        posted: false as const,
        reason: "eval",
        symbol,
      };
    }

    const brief = await buildFnoMorningBrief({ symbol });
    const subj = subject ?? buildFnoMorningSubject(brief);
    const html = buildFnoMorningHtml(brief);
    const text = buildFnoMorningText(brief);
    try {
      const result = await sendSmtpEmail({ subject: subj, html, text });
      return { ok: true as const, brief, email: result };
    } catch (err) {
      return {
        ok: false as const,
        brief,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  },
});
