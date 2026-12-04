#!/usr/bin/env npx tsx
/**
 * One-shot: build NIFTY F&O morning brief and SMTP it.
 * Requires SMTP_USER, SMTP_PASS, EMAIL_TO (or .env).
 */
import { buildFnoMorningBrief } from "../bot/lib/fno-morning.ts";
import {
  buildFnoMorningHtml,
  buildFnoMorningSubject,
  buildFnoMorningText,
} from "../bot/lib/email-fno-morning.ts";
import { sendSmtpEmail } from "../bot/lib/smtp.ts";

const symbol = (process.argv[2] ?? "NIFTY").toUpperCase();

const brief = await buildFnoMorningBrief({ symbol });
const subject = buildFnoMorningSubject(brief);
const html = buildFnoMorningHtml(brief);
const text = buildFnoMorningText(brief);

console.log(text);
console.log("---");

try {
  const result = await sendSmtpEmail({ subject, html, text });
  console.log(JSON.stringify({ ok: true, result, confidence: brief.confidence }, null, 2));
} catch (err) {
  console.error(
    JSON.stringify(
      {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        briefSummary: {
          symbol: brief.symbol,
          spot: brief.spot,
          atmStrike: brief.atmStrike,
          atmCallOpen: brief.atmCallOpen,
          atmPutOpen: brief.atmPutOpen,
          estimatedEod: brief.estimatedEod,
          confidence: brief.confidence,
          chainOk: brief.chainOk,
          chainError: brief.chainError,
        },
      },
      null,
      2,
    ),
  );
  process.exitCode = 1;
}
