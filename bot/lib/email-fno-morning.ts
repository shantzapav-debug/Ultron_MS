import type { FnoMorningBrief } from "./fno-morning.js";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function num(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "n/a";
  return n.toLocaleString("en-IN", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

export function buildFnoMorningSubject(brief: FnoMorningBrief): string {
  const spot = brief.spot != null ? ` @ ${num(brief.spot, 0)}` : "";
  return `F&O morning — ${brief.symbol}${spot} · conf ${brief.confidence}`;
}

export function buildFnoMorningText(brief: FnoMorningBrief): string {
  const v = brief.priorValidation;
  const lines = [
    `Ultron_MS F&O morning brief (${brief.asOfIst} IST)`,
    `${brief.symbol} / ${brief.yahooSymbol}`,
    `Spot: ${num(brief.spot)} | Expiry: ${brief.expiry ?? "n/a"} | ATM: ${brief.atmStrike ?? "n/a"}`,
    `ATM Call open: ${num(brief.atmCallOpen)} | ATM Put open: ${num(brief.atmPutOpen)}`,
    `PCR OI: ${num(brief.pcrOi)} | Max pain: ${brief.maxPain ?? "n/a"}`,
    `Call wall: ${brief.callWall ? `${brief.callWall.strike} (OI ${brief.callWall.oi})` : "n/a"}`,
    `Put wall: ${brief.putWall ? `${brief.putWall.strike} (OI ${brief.putWall.oi})` : "n/a"}`,
    `History days: ${brief.historySampleDays}`,
    `Avg open→close %: ${num(brief.avgOpenToClosePct)} | Median: ${num(brief.medianOpenToClosePct)} | Recent EWMA: ${num(brief.recentWeightedOpenToClosePct)}`,
    `Estimated EOD: ${num(brief.estimatedEod)}${
      brief.estimatedEodBand
        ? ` (band ${num(brief.estimatedEodBand.low)}–${num(brief.estimatedEodBand.high)})`
        : ""
    }`,
    `Estimate method: ${brief.estimateMethod}`,
    `Confidence: ${brief.confidence}/100`,
    ...brief.confidenceNotes.map((n) => `- ${n}`),
  ];
  if (v) {
    lines.push(
      "",
      "Prior-day validation (learning loop)",
      `Prior forecast EOD: ${num(v.prior.estimatedEod)} | Actual open: ${num(v.actualOpen)} | Actual close: ${num(v.actualClose)}`,
      `EOD error: ${num(v.eodErrorPts, 1)} pts (${num(v.eodErrorPct)}%) | Direction OK: ${v.directionOk == null ? "n/a" : v.directionOk ? "yes" : "no"} | Inside band: ${v.insideBand == null ? "n/a" : v.insideBand ? "yes" : "no"}`,
      ...v.notes.map((n) => `- ${n}`),
    );
  }
  lines.push(
    "",
    "Decision frames only — not personalized financial advice.",
  );
  if (brief.chainError) lines.push(`Chain error: ${brief.chainError}`);
  if (brief.barsError) lines.push(`Bars error: ${brief.barsError}`);
  return lines.join("\n");
}

export function buildFnoMorningHtml(brief: FnoMorningBrief): string {
  const confColor =
    brief.confidence >= 70
      ? "#0f766e"
      : brief.confidence >= 50
        ? "#a16207"
        : "#b91c1c";
  const rows = [
    ["Spot", num(brief.spot)],
    ["Expiry", brief.expiry ?? "n/a"],
    ["ATM strike", brief.atmStrike != null ? String(brief.atmStrike) : "n/a"],
    ["ATM Call (open LTP)", num(brief.atmCallOpen)],
    ["ATM Put (open LTP)", num(brief.atmPutOpen)],
    ["PCR OI", num(brief.pcrOi)],
    ["Max pain", brief.maxPain != null ? String(brief.maxPain) : "n/a"],
    [
      "Call wall",
      brief.callWall
        ? `${brief.callWall.strike} (OI ${brief.callWall.oi.toLocaleString("en-IN")})`
        : "n/a",
    ],
    [
      "Put wall",
      brief.putWall
        ? `${brief.putWall.strike} (OI ${brief.putWall.oi.toLocaleString("en-IN")})`
        : "n/a",
    ],
    ["History sample (days)", String(brief.historySampleDays)],
    ["Avg open→close %", num(brief.avgOpenToClosePct)],
    ["Median open→close %", num(brief.medianOpenToClosePct)],
    ["Recent EWMA open→close %", num(brief.recentWeightedOpenToClosePct)],
    ["Estimated EOD", num(brief.estimatedEod)],
    [
      "EOD band",
      brief.estimatedEodBand
        ? `${num(brief.estimatedEodBand.low)} – ${num(brief.estimatedEodBand.high)}`
        : "n/a",
    ],
    ["Estimate method", brief.estimateMethod],
  ];

  const v = brief.priorValidation;
  if (v) {
    rows.push(
      ["Prior forecast EOD", num(v.prior.estimatedEod)],
      ["Prior actual open", num(v.actualOpen)],
      ["Prior actual close", num(v.actualClose)],
      [
        "Prior EOD error",
        `${num(v.eodErrorPts, 1)} pts (${num(v.eodErrorPct)}%)`,
      ],
      [
        "Prior direction / band",
        `dir ${v.directionOk == null ? "n/a" : v.directionOk ? "OK" : "MISS"} · band ${v.insideBand == null ? "n/a" : v.insideBand ? "inside" : "outside"}`,
      ],
    );
  }

  const table = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#64748b">${esc(k)}</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-weight:600">${esc(v)}</td></tr>`,
    )
    .join("");

  const notes = brief.confidenceNotes
    .map((n) => `<li style="margin:4px 0">${esc(n)}</li>`)
    .join("");

  const errs = [
    brief.chainError
      ? `<p style="color:#b91c1c">Chain: ${esc(brief.chainError)}</p>`
      : "",
    brief.barsError
      ? `<p style="color:#b91c1c">Bars: ${esc(brief.barsError)}</p>`
      : "",
  ].join("");

  const learn = v
    ? `<div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;font-size:13px;color:#334155">
        <strong>Learning loop</strong> — yesterday’s forecast is scored vs actual open/close and used to damp today’s estimate.
      </div>`
    : "";

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /></head>
<body style="margin:0;background:#f8fafc;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#0f172a">
  <div style="max-width:640px;margin:24px auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
    <div style="padding:20px 24px;background:#0f172a;color:#f8fafc">
      <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.7">Ultron_MS · F&amp;O morning</div>
      <h1 style="margin:8px 0 4px;font-size:22px">${esc(brief.symbol)} morning levels</h1>
      <div style="font-size:13px;opacity:0.85">${esc(brief.asOfIst)} IST · ${esc(brief.yahooSymbol)}</div>
    </div>
    <div style="padding:20px 24px">
      <div style="display:inline-block;padding:8px 14px;border-radius:999px;background:${confColor};color:#fff;font-weight:700;margin-bottom:16px">
        Confidence ${brief.confidence}/100
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:14px">${table}</table>
      ${learn}
      <h2 style="font-size:15px;margin:20px 0 8px">Confidence notes</h2>
      <ul style="margin:0;padding-left:18px;font-size:13px;color:#334155">${notes}</ul>
      ${errs}
      <p style="margin-top:20px;font-size:11px;color:#94a3b8">Decision frames only — not personalized financial advice. NSE premiums can lag or fail from cloud egress.</p>
    </div>
  </div>
</body></html>`;
}
