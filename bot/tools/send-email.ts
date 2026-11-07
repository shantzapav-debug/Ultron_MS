import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { sendSmtpEmail } from "../lib/smtp.js";

export default defineTool({
  description: prompt`
    Send an email via the configured Gmail SMTP (weekly Ultron_MS invest brief).
    Use after you have gathered stock performance and IPO / invest candidates.
    Do not include secrets. Body should be plain text, concise, decision frames not advice.
  `,
  effect: "write",
  inputSchema: z.object({
    subject: z.string().min(3).max(200),
    text: z.string().min(20).max(20000),
    to: z
      .string()
      .email()
      .optional()
      .describe("Optional override; defaults to EMAIL_TO"),
  }),
  dryRunResult: ({ subject, to }) => ({
    ok: true,
    dryRun: true,
    subject,
    to: to ?? "(EMAIL_TO)",
  }),
  async execute({ subject, text, to }, ctx) {
    if (ctx.session.purpose === "eval") {
      return {
        ok: true,
        posted: false,
        reason: "eval",
        subject,
      };
    }
    return sendSmtpEmail({ subject, text, to });
  },
});
