export type DashboardIdea = {
  name: string;
  kind: "etf" | "index" | "stock" | "ipo" | "fno";
  action: "consider" | "watch" | "skip";
  whyPurchase: string;
  metrics: string;
  risks: string;
};

export type DashboardHolding = {
  name: string;
  snapshot: string;
  read: string;
};

export type DashboardBrief = {
  headline: string;
  asOf: string;
  weekFocus: string;
  holdings: DashboardHolding[];
  purchaseIdeas: DashboardIdea[];
  nextWeek: string[];
  disclaimer?: string;
};

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function actionStyle(action: DashboardIdea["action"]): {
  bg: string;
  label: string;
} {
  if (action === "consider") return { bg: "#0f766e", label: "CONSIDER" };
  if (action === "watch") return { bg: "#b45309", label: "WATCH" };
  return { bg: "#64748b", label: "SKIP" };
}

export function buildDashboardHtml(brief: DashboardBrief): string {
  const ideas = brief.purchaseIdeas
    .map((idea) => {
      const a = actionStyle(idea.action);
      return `
      <tr>
        <td style="padding:16px 18px;border-bottom:1px solid #e2e8f0;vertical-align:top;">
          <div style="font-size:16px;font-weight:700;color:#0f172a;">${esc(idea.name)}</div>
          <div style="margin-top:4px;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">${esc(idea.kind)}</div>
        </td>
        <td style="padding:16px 18px;border-bottom:1px solid #e2e8f0;vertical-align:top;">
          <span style="display:inline-block;background:${a.bg};color:#fff;font-size:11px;font-weight:700;padding:4px 10px;border-radius:4px;">${a.label}</span>
        </td>
        <td style="padding:16px 18px;border-bottom:1px solid #e2e8f0;vertical-align:top;font-size:14px;color:#334155;line-height:1.45;">
          <div><strong style="color:#0f172a;">Why</strong> — ${esc(idea.whyPurchase)}</div>
          <div style="margin-top:8px;"><strong style="color:#0f172a;">Metrics</strong> — ${esc(idea.metrics)}</div>
          <div style="margin-top:8px;"><strong style="color:#0f172a;">Risk</strong> — ${esc(idea.risks)}</div>
        </td>
      </tr>`;
    })
    .join("");

  const holdings = brief.holdings
    .map(
      (h) => `
    <tr>
      <td style="padding:14px 18px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${esc(h.name)}</td>
      <td style="padding:14px 18px;border-bottom:1px solid #e2e8f0;color:#334155;font-size:14px;">${esc(h.snapshot)}</td>
      <td style="padding:14px 18px;border-bottom:1px solid #e2e8f0;color:#334155;font-size:14px;">${esc(h.read)}</td>
    </tr>`,
    )
    .join("");

  const next = brief.nextWeek
    .map(
      (n) =>
        `<li style="margin:0 0 8px;color:#334155;font-size:14px;line-height:1.4;">${esc(n)}</li>`,
    )
    .join("");

  const disclaimer =
    brief.disclaimer ??
    "Decision frames only — not personalized financial advice. Verify on Groww/NSE before acting.";

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
        <tr>
          <td style="background:linear-gradient(135deg,#0f172a 0%,#134e4a 100%);padding:28px 28px 22px;">
            <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#99f6e4;font-weight:700;">Ultron_MS · Market Share</div>
            <div style="margin-top:10px;font-size:26px;line-height:1.25;font-weight:800;color:#ffffff;">${esc(brief.headline)}</div>
            <div style="margin-top:10px;font-size:13px;color:#cbd5e1;">As of ${esc(brief.asOf)} · ${esc(brief.weekFocus)}</div>
          </td>
        </tr>

        <tr>
          <td style="padding:22px 28px 8px;">
            <div style="font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#0f766e;">This week's purchase dashboard</div>
            <div style="margin-top:6px;font-size:14px;color:#475569;line-height:1.45;">Indexes, ETFs, stocks, IPOs, and F&amp;O frames — with why to buy or wait.</div>
          </td>
        </tr>

        <tr>
          <td style="padding:8px 20px 8px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
              <tr style="background:#f8fafc;">
                <th align="left" style="padding:12px 18px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;">Name</th>
                <th align="left" style="padding:12px 18px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;">Action</th>
                <th align="left" style="padding:12px 18px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;">Why / metrics / risk</th>
              </tr>
              ${ideas || `<tr><td colspan="3" style="padding:18px;color:#64748b;">No purchase ideas this week.</td></tr>`}
            </table>
          </td>
        </tr>

        <tr>
          <td style="padding:18px 28px 8px;">
            <div style="font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#0f766e;">Holdings pulse</div>
          </td>
        </tr>
        <tr>
          <td style="padding:8px 20px 8px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
              <tr style="background:#f8fafc;">
                <th align="left" style="padding:12px 18px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;">Holding</th>
                <th align="left" style="padding:12px 18px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;">Snapshot</th>
                <th align="left" style="padding:12px 18px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;">Read</th>
              </tr>
              ${holdings || `<tr><td colspan="3" style="padding:18px;color:#64748b;">No holdings snapshot.</td></tr>`}
            </table>
          </td>
        </tr>

        <tr>
          <td style="padding:18px 28px 28px;">
            <div style="font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#0f766e;">Re-check next week</div>
            <ul style="margin:10px 0 0;padding-left:18px;">${next}</ul>
            <p style="margin:18px 0 0;font-size:12px;color:#94a3b8;line-height:1.4;">${esc(disclaimer)}</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function buildDashboardText(brief: DashboardBrief): string {
  const lines: string[] = [
    `Ultron_MS — ${brief.headline}`,
    `As of ${brief.asOf} | ${brief.weekFocus}`,
    "",
    "PURCHASE DASHBOARD (ETF / index / stock / IPO)",
    ...brief.purchaseIdeas.map(
      (i) =>
        `- [${i.action.toUpperCase()}] ${i.name} (${i.kind})\n  Why: ${i.whyPurchase}\n  Metrics: ${i.metrics}\n  Risk: ${i.risks}`,
    ),
    "",
    "HOLDINGS PULSE",
    ...brief.holdings.map(
      (h) => `- ${h.name}: ${h.snapshot} | ${h.read}`,
    ),
    "",
    "NEXT WEEK",
    ...brief.nextWeek.map((n) => `- ${n}`),
    "",
    brief.disclaimer ??
      "Decision frames only — not personalized financial advice.",
  ];
  return lines.join("\n");
}
