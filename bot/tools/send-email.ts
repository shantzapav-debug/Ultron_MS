import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  buildDashboardHtml,
  buildDashboardText,
  type DashboardBrief,
} from "../lib/email-dashboard.js";
import { sendSmtpEmail } from "../lib/smtp.js";

const ideaSchema = z.object({
  name: z.string(),
  kind: z.enum(["etf", "index", "stock", "ipo", "fno"]),
  action: z.enum(["consider", "watch", "skip"]),
  whyPurchase: z.string(),
  metrics: z.string(),
  risks: z.string(),
});

const holdingSchema = z.object({
  name: z.string(),
  snapshot: z.string(),
  read: z.string(),
});

export default defineTool({
  description: prompt`
    Email the Ultron_MS invest dashboard (HTML) to all EMAIL_TO recipients.
    Prefer the dashboard object so the email looks like a purchase dashboard —
    include ETFs/indexes AND stocks/IPOs/F&O rows as relevant — not IPOs only, not BeES-only.
    Call after tools have produced metrics. Decision frames only, not advice.
  `,
  effect: "write",
  inputSchema: z.object({
    subject: z.string().min(3).max(200),
    dashboard: z.object({
      headline: z.string(),
      asOf: z.string(),
      weekFocus: z.string(),
      holdings: z.array(holdingSchema).default([]),
      purchaseIdeas: z.array(ideaSchema).min(1).max(8),
      nextWeek: z.array(z.string()).min(1).max(8),
      disclaimer: z.string().optional(),
    }),
    to: z
      .string()
      .optional()
      .describe("Optional comma-separated override; defaults to EMAIL_TO list"),
  }),
  dryRunResult: ({ subject, to, dashboard }) => ({
    ok: true,
    dryRun: true,
    subject,
    to: to ?? "(EMAIL_TO)",
    ideaCount: dashboard.purchaseIdeas.length,
  }),
  async execute({ subject, dashboard, to }, ctx) {
    if (ctx.session.purpose === "eval") {
      return {
        ok: true,
        posted: false,
        reason: "eval",
        subject,
      };
    }

    const brief = dashboard as DashboardBrief;
    const text = buildDashboardText(brief);
    const html = buildDashboardHtml(brief);
    return sendSmtpEmail({ subject, text, html, to });
  },
});
