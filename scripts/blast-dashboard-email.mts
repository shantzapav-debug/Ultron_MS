/**
 * Deterministic dashboard blast: metrics from Yahoo + IPO headlines → HTML email to all EMAIL_TO.
 */
import {
  buildDashboardHtml,
  buildDashboardText,
  type DashboardBrief,
  type DashboardIdea,
} from "../bot/lib/email-dashboard.ts";
import { sendSmtpEmail } from "../bot/lib/smtp.ts";
import { fetchGoogleNewsRss, fetchStockPerformance } from "../bot/lib/yahoo.ts";

type Row = {
  name: string;
  kind: DashboardIdea["kind"];
  symbol?: string;
};

const WATCHLIST: Row[] = [
  { name: "Nippon India ETF Nifty BeES", kind: "etf", symbol: "NIFTYBEES.NS" },
  { name: "Nifty 50 (via BeES proxy)", kind: "index", symbol: "NIFTYBEES.NS" },
  { name: "Nippon India ETF Bank BeES", kind: "etf", symbol: "BANKBEES.NS" },
  { name: "Vodafone Idea (Vi)", kind: "stock", symbol: "IDEA.NS" },
  { name: "NVIDIA", kind: "stock", symbol: "NVDA" },
];

function fmtPct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "n/a";
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
}

function decide(returnPct: number | null, maxDd: number | null): {
  action: DashboardIdea["action"];
  why: string;
} {
  if (returnPct == null) {
    return {
      action: "watch",
      why: "Incomplete metrics — wait for a clean tape before sizing.",
    };
  }
  if (returnPct >= 4 && (maxDd == null || maxDd > -18)) {
    return {
      action: "consider",
      why: "3-month trend is constructive with drawdown still manageable for a core/satellite add.",
    };
  }
  if (returnPct >= 0) {
    return {
      action: "watch",
      why: "Positive but modest 3-month return — fine to accumulate on dips, not chase.",
    };
  }
  if (returnPct > -8) {
    return {
      action: "watch",
      why: "Soft patch — only add if thesis is index/ETF diversification, not momentum.",
    };
  }
  return {
    action: "skip",
    why: "Weak 3-month tape — prefer repair/confirmation before fresh purchase.",
  };
}

const asOf = new Date().toISOString().slice(0, 10);
const purchaseIdeas: DashboardIdea[] = [];
const holdings: DashboardBrief["holdings"] = [];

for (const row of WATCHLIST) {
  if (!row.symbol) continue;
  try {
    const p = await fetchStockPerformance({
      symbol: row.symbol,
      range: "3mo",
      interval: "1d",
    });
    const decision = decide(p.returnPct, p.maxDrawdownPct);
    const metrics =
      `Last ₹${p.regularMarketPrice?.toFixed?.(2) ?? p.regularMarketPrice} | 3mo ${fmtPct(p.returnPct)} | max DD ${fmtPct(p.maxDrawdownPct)} | range ₹${p.low?.toFixed?.(2)}–₹${p.high?.toFixed?.(2)}`;

    purchaseIdeas.push({
      name: row.name,
      kind: row.kind,
      action: row.kind === "stock" && row.symbol === "IDEA.NS"
        ? decision.action === "consider"
          ? "watch"
          : decision.action
        : decision.action,
      whyPurchase:
        row.kind === "etf" || row.kind === "index"
          ? `${decision.why} Broad India beta via liquid BeES/Nippon wrapper — useful core sleeve when metrics are healthy.`
          : `${decision.why} Single-name telecom risk — size smaller than index ETFs.`,
      metrics,
      risks:
        row.kind === "stock"
          ? "High idiosyncratic / funding narrative risk vs index ETFs."
          : "Market beta, tracking error, and India macro/FII flows.",
    });

    if (row.symbol === "IDEA.NS" || row.symbol === "NIFTYBEES.NS") {
      holdings.push({
        name: row.name,
        snapshot: metrics,
        read:
          decision.action === "consider"
            ? "Constructive 3mo — eligible for a measured add frame."
            : decision.action === "watch"
              ? "Mixed/soft — watch levels; don't chase."
              : "Weak — avoid fresh buy until repair.",
      });
    }
  } catch (err) {
    purchaseIdeas.push({
      name: row.name,
      kind: row.kind,
      action: "watch",
      whyPurchase: "Could not load live metrics this run — keep on the radar.",
      metrics: err instanceof Error ? err.message : String(err),
      risks: "Data gap.",
    });
  }
}

const ipoNews = await fetchGoogleNewsRss("India IPO upcoming OR open", 6).catch(
  () => [],
);
for (const item of ipoNews.slice(0, 2)) {
  purchaseIdeas.push({
    name: item.title.slice(0, 90),
    kind: "ipo",
    action: "watch",
    whyPurchase:
      "IPO headline only — use as a research lead, not an automatic purchase. Confirm DRHP, peers, and GMP from primary sources.",
    metrics: `${item.publisher ?? "news"} · ${item.publishedAt ?? "n/a"}`,
    risks: "Subscription/GMP chatter is noisy; allotment and listing gaps are real.",
  });
}

const brief: DashboardBrief = {
  headline: "What to buy / watch this week",
  asOf,
  weekFocus: "Nifty & Nippon BeES metrics + Vi pulse + IPO watch (not IPO-only)",
  holdings,
  purchaseIdeas: purchaseIdeas.slice(0, 8),
  nextWeek: [
    "Re-check NIFTYBEES / BANKBEES 3mo return and drawdown before adding.",
    "If adding India beta, prefer liquid BeES/Nippon ETFs over single-name chase.",
    "VI: only revisit on funding/AGR clarity — not on prepaid headlines alone.",
    "IPO names: verify DRHP + peer multiples before any apply frame.",
  ],
};

const subject = `Ultron_MS weekly dashboard — what to buy / watch (${asOf})`;
const text = buildDashboardText(brief);
const html = buildDashboardHtml(brief);
const result = await sendSmtpEmail({ subject, text, html });
console.log(JSON.stringify({ ...result, ideas: brief.purchaseIdeas.map((i) => ({ name: i.name, action: i.action, kind: i.kind })) }, null, 2));
