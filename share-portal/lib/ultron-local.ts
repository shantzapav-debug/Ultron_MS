/**
 * Local Ultron decision-pack responder for the invite gate.
 * Uses Groww IPO dashboard (public page data), Yahoo, news, and optional Jev.
 * Note: Groww MCP currently covers stocks/F&O/portfolio — not IPO lists —
 * so open-IPO Ask reads groww.in/ipo embedded data (same source Groww shows).
 */

type NewsItem = { title: string; link: string; published?: string };

type YahooPerf = {
  symbol: string;
  shortName: string | null;
  price: number | null;
  returnPct: number | null;
  maxDrawdownPct: number | null;
  error?: string;
};

type JevSummary = {
  composite0to100: number | null;
  action: string | null;
  confidence: number | null;
  evidenceEnough: number | null;
  model: string | null;
  error?: string;
};

type GrowwOpenIpo = {
  name: string;
  symbol: string;
  board: "Mainboard" | "SME";
  priceBand: string;
  subscription: number | null;
  openDate: string;
  closeDate: string;
  openMs: number;
  closeMs: number;
  searchId: string;
  isPreApply: boolean;
  status: "open" | "pre_apply" | "upcoming";
  growwUrl: string;
};

type GrowwIpoResearch = {
  searchId: string;
  about: string | null;
  sector: string | null;
  pros: string[];
  cons: string[];
  financials: string[];
  peers: string[];
  issueSizeCr: number | null;
  subscriptionBreakup: string[];
  error?: string;
};

function stripTags(html: string): string {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function istDate(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

async function fetchGoogleNews(query: string, limit = 8): Promise<NewsItem[]> {
  const url =
    "https://news.google.com/rss/search?q=" +
    encodeURIComponent(query) +
    "&hl=en-IN&gl=IN&ceid=IN:en";
  const res = await fetch(url, {
    headers: { "user-agent": "UltronInviteGate/1.0" },
  });
  if (!res.ok) throw new Error(`news_http_${res.status}`);
  const xml = await res.text();
  const items: NewsItem[] = [];
  const blocks = xml.split(/<item>/i).slice(1);
  for (const block of blocks) {
    const title = stripTags(
      (block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim(),
    );
    const link = (
      block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ??
      block.match(/<link[^>]*href="([^"]+)"/i)?.[1] ??
      ""
    ).trim();
    const published = (
      block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? ""
    ).trim();
    if (!title) continue;
    items.push({ title, link, published: published || undefined });
    if (items.length >= limit) break;
  }
  return items;
}

async function fetchYahoo(symbol: string): Promise<YahooPerf> {
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?range=3mo&interval=1d`;
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "UltronInviteGate/1.0" },
    });
    if (!res.ok) {
      return {
        symbol,
        shortName: null,
        price: null,
        returnPct: null,
        maxDrawdownPct: null,
        error: `http_${res.status}`,
      };
    }
    const json = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: { shortName?: string; regularMarketPrice?: number };
          indicators?: { quote?: Array<{ close?: Array<number | null> }> };
        }>;
      };
    };
    const result = json.chart?.result?.[0];
    const closes = (result?.indicators?.quote?.[0]?.close ?? []).filter(
      (c): c is number => typeof c === "number" && Number.isFinite(c),
    );
    let returnPct: number | null = null;
    let maxDrawdownPct: number | null = null;
    if (closes.length >= 2) {
      const first = closes[0]!;
      const last = closes[closes.length - 1]!;
      returnPct = ((last - first) / first) * 100;
      let peak = closes[0]!;
      let worst = 0;
      for (const c of closes) {
        if (c > peak) peak = c;
        const dd = ((c - peak) / peak) * 100;
        if (dd < worst) worst = dd;
      }
      maxDrawdownPct = worst;
    }
    return {
      symbol,
      shortName: result?.meta?.shortName ?? null,
      price: result?.meta?.regularMarketPrice ?? null,
      returnPct,
      maxDrawdownPct,
    };
  } catch (err) {
    return {
      symbol,
      shortName: null,
      price: null,
      returnPct: null,
      maxDrawdownPct: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function priceBandFromCategories(
  categories:
    | Array<{ minPrice?: number; maxPrice?: number; category?: string }>
    | undefined,
): string {
  const ind = (categories ?? []).find((c) => c.category === "IND");
  const minP = ind?.minPrice ?? categories?.[0]?.minPrice;
  const maxP = ind?.maxPrice ?? categories?.[0]?.maxPrice;
  if (minP == null || maxP == null) return "n/a";
  return minP === maxP ? `₹${minP}` : `₹${minP} – ₹${maxP}`;
}

/** Groww public IPO dashboard (same lists as groww.in/ipo). */
export async function fetchGrowwOpenIpos(): Promise<{
  ok: boolean;
  items: GrowwOpenIpo[];
  upcoming: GrowwOpenIpo[];
  error?: string;
}> {
  try {
    const res = await fetch("https://groww.in/ipo", {
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; UltronInviteGate/1.0; +research)",
        accept: "text/html",
      },
    });
    if (!res.ok) {
      return {
        ok: false,
        items: [],
        upcoming: [],
        error: `groww_http_${res.status}`,
      };
    }
    const html = await res.text();
    const m = html.match(
      /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/,
    );
    if (!m?.[1]) {
      return {
        ok: false,
        items: [],
        upcoming: [],
        error: "groww_next_data_missing",
      };
    }
    const data = JSON.parse(m[1]) as {
      props?: {
        pageProps?: {
          openDataList?: Array<{
            symbol?: string;
            companyName?: string;
            searchId?: string;
            isSme?: boolean;
            bidStartTimestamp?: number;
            bidEndTimestamp?: number;
            overallSubscription?: number | null;
            isPreApply?: boolean;
            categories?: Array<{
              minPrice?: number;
              maxPrice?: number;
              category?: string;
            }>;
          }>;
          upcomingDataList?: Array<{
            symbol?: string;
            companyName?: string;
            searchId?: string;
            isSme?: boolean;
            bidStartTimestamp?: number;
          }>;
        };
      };
    };
    const now = Date.now();
    const items: GrowwOpenIpo[] = [];
    for (const row of data.props?.pageProps?.openDataList ?? []) {
      const name = row.companyName?.trim();
      const symbol = row.symbol?.trim();
      if (!name || !symbol) continue;
      const start = row.bidStartTimestamp ?? 0;
      const end = row.bidEndTimestamp ?? 0;
      const searchId = row.searchId ?? symbol.toLowerCase();
      const base = {
        name,
        symbol,
        board: (row.isSme ? "SME" : "Mainboard") as "Mainboard" | "SME",
        priceBand: priceBandFromCategories(row.categories),
        subscription:
          typeof row.overallSubscription === "number"
            ? row.overallSubscription
            : null,
        openDate: start ? istDate(start) : "n/a",
        closeDate: end ? istDate(end) : "n/a",
        openMs: start,
        closeMs: end,
        searchId,
        isPreApply: Boolean(row.isPreApply),
        growwUrl: `https://groww.in/ipo/${searchId}`,
      };
      const live =
        !row.isPreApply &&
        start > 0 &&
        end > 0 &&
        now >= start &&
        now <= end;
      if (live) {
        items.push({ ...base, status: "open" });
      } else if (row.isPreApply || (start > now && start > 0)) {
        items.push({
          ...base,
          status: row.isPreApply ? "pre_apply" : "upcoming",
        });
      }
    }

    const upcoming: GrowwOpenIpo[] = [];
    for (const row of data.props?.pageProps?.upcomingDataList ?? []) {
      const name = row.companyName?.trim();
      const symbol = (row.symbol ?? row.searchId ?? "").trim();
      if (!name) continue;
      const start = row.bidStartTimestamp ?? 0;
      const searchId =
        row.searchId ?? (symbol.toLowerCase() || name.toLowerCase());
      upcoming.push({
        name,
        symbol: symbol || searchId,
        board: row.isSme ? "SME" : "Mainboard",
        priceBand: "n/a",
        subscription: null,
        openDate: start ? istDate(start) : "TBA",
        closeDate: "TBA",
        openMs: start,
        closeMs: 0,
        searchId,
        isPreApply: false,
        status: "upcoming",
        growwUrl: `https://groww.in/ipo/${searchId}`,
      });
    }

    return {
      ok: items.some((i) => i.status === "open") || upcoming.length > 0,
      items: items.filter((i) => i.status === "open"),
      upcoming: [
        ...items.filter((i) => i.status !== "open"),
        ...upcoming,
      ],
    };
  } catch (err) {
    return {
      ok: false,
      items: [],
      upcoming: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function fetchGrowwIpoResearch(
  searchId: string,
): Promise<GrowwIpoResearch> {
  try {
    const res = await fetch(`https://groww.in/ipo/${encodeURIComponent(searchId)}`, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; UltronInviteGate/1.0; +research)",
        accept: "text/html",
      },
    });
    if (!res.ok) {
      return {
        searchId,
        about: null,
        sector: null,
        pros: [],
        cons: [],
        financials: [],
        peers: [],
        issueSizeCr: null,
        subscriptionBreakup: [],
        error: `groww_detail_http_${res.status}`,
      };
    }
    const html = await res.text();
    const m = html.match(
      /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/,
    );
    if (!m?.[1]) {
      return {
        searchId,
        about: null,
        sector: null,
        pros: [],
        cons: [],
        financials: [],
        peers: [],
        issueSizeCr: null,
        subscriptionBreakup: [],
        error: "groww_detail_missing",
      };
    }
    const data = JSON.parse(m[1]) as {
      props?: {
        pageProps?: {
          ipoData?: {
            aboutCompany?: { aboutCompany?: string; yearFounded?: string };
            sector?: string;
            pros?: string[];
            cons?: string[];
            issueSize?: number;
            financials?: Array<{
              title?: string;
              yearly?: Record<string, number>;
            }>;
            peerList?: Array<{ companyName?: string; symbol?: string }>;
            subscriptionRates?: Array<{
              categoryName?: string;
              subscriptionRate?: number;
            }>;
          };
        };
      };
    };
    const d = data.props?.pageProps?.ipoData ?? {};
    const about = d.aboutCompany?.aboutCompany?.trim() || null;
    const financials: string[] = [];
    for (const row of d.financials ?? []) {
      const years = Object.entries(row.yearly ?? {}).sort(([a], [b]) =>
        a.localeCompare(b),
      );
      if (!row.title || !years.length) continue;
      financials.push(
        `${row.title}: ` +
          years.map(([y, v]) => `${y}=${v}`).join(", ") +
          " (₹ Cr, Groww)",
      );
    }
    const peers = (d.peerList ?? [])
      .map((p) => p.companyName || p.symbol || "")
      .filter(Boolean)
      .slice(0, 5);
    const shortCat = (name: string | undefined) => {
      const n = (name ?? "").toLowerCase();
      if (n.includes("qualified") || n === "qib") return "QIB";
      if (n.includes("non-institutional") || n === "nii" || n.includes("hni"))
        return "NII";
      if (n.includes("retail") || n === "rii") return "Retail";
      if (n.includes("employee")) return "Emp";
      if (n.includes("anchor")) return "Anchor";
      if (n.includes("total")) return "Total";
      return name ?? "Cat";
    };
    const subscriptionBreakup = (d.subscriptionRates ?? [])
      .filter((s) => typeof s.subscriptionRate === "number")
      .map(
        (s) =>
          `${shortCat(s.categoryName)} ${Number(s.subscriptionRate!.toFixed(2))}x`,
      );
    const issueSizeCr =
      typeof d.issueSize === "number"
        ? d.issueSize >= 1e5
          ? d.issueSize / 1e7
          : d.issueSize
        : null;
    return {
      searchId,
      about: about ? about.slice(0, 700) : null,
      sector: d.sector ?? null,
      pros: (d.pros ?? []).slice(0, 3).map((p) => p.slice(0, 280)),
      cons: (d.cons ?? []).slice(0, 3).map((c) => c.slice(0, 280)),
      financials: financials.slice(0, 4),
      peers,
      issueSizeCr,
      subscriptionBreakup,
    };
  } catch (err) {
    return {
      searchId,
      about: null,
      sector: null,
      pros: [],
      cons: [],
      financials: [],
      peers: [],
      issueSizeCr: null,
      subscriptionBreakup: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function wantsOpenIpoShortlist(message: string): boolean {
  const lower = message.toLowerCase();
  if (!/\bipos?\b/.test(lower)) return false;
  return (
    /\b(3|three|few|top|best|suggest|recommend|shortlist|which|open|invest|apply|buy|bet|now|today|upcoming|week|purchase)\b/.test(
      lower,
    ) || /\bipos?\b.*\b(now|today|open|upcoming)\b/.test(lower)
  );
}

function wantsUpcomingWeek(message: string): boolean {
  const lower = message.toLowerCase();
  return /\bupcoming\b|\bthis week\b|\bnext week\b|\bcoming week\b/.test(
    lower,
  );
}

function endOfWeekMsIst(fromMs = Date.now()): number {
  // Approximate: next 7 days from now (covers "upcoming week" asks).
  return fromMs + 7 * 24 * 60 * 60 * 1000;
}

function guessSubjects(message: string): {
  kind: "ipo" | "stock" | "general";
  subject: string;
  symbols: string[];
  dependency: string | null;
  openIpoAsk: boolean;
} {
  const lower = message.toLowerCase();
  const openIpoAsk = wantsOpenIpoShortlist(message);
  const isIpo = /\bipos?\b|listing|gmp|subscription/.test(lower);
  let subject = openIpoAsk
    ? "Open Indian IPOs (Groww dashboard)"
    : message.trim().slice(0, 160);
  let dependency: string | null = null;
  const symbols: string[] = ["^NSEI"];

  if (openIpoAsk) {
    // keep subject as open IPO ask
  } else if (/matangi/.test(lower)) {
    subject = "Matangi Rubber IPO";
    dependency = "JK Tyre (key customer concentration)";
    symbols.push("JKTYRE.NS");
  } else if (/jk\s*tyre|jktyre/.test(lower)) {
    subject = "JK Tyre";
    symbols.push("JKTYRE.NS");
  } else if (/nifty|bank\s*nifty/.test(lower)) {
    subject = /bank/.test(lower) ? "Bank Nifty" : "Nifty 50";
    if (/bank/.test(lower)) symbols.push("^NSEBANK");
  } else if (/vodafone|idea|\bvi\b/.test(lower)) {
    subject = "Vodafone Idea";
    symbols.push("IDEA.NS");
  } else if (!isIpo) {
    const m = message.match(/\b([A-Z][A-Za-z0-9&.\- ]{1,40})\b/);
    if (m?.[1] && !/tell|what|which|suggest/i.test(m[1])) {
      subject = m[1].trim();
    }
  }

  return {
    kind: isIpo || openIpoAsk ? "ipo" : symbols.length > 1 ? "stock" : "general",
    subject,
    symbols: [...new Set(symbols)],
    dependency,
    openIpoAsk,
  };
}

function shortlistOpenIpos(items: GrowwOpenIpo[], n = 3): GrowwOpenIpo[] {
  const scored = [...items].map((ipo) => {
    let score = 0;
    if (ipo.board === "Mainboard") score += 30;
    if (ipo.subscription != null) score += Math.min(40, ipo.subscription * 10);
    // Prefer issues closing sooner (still open) as "actionable now"
    score += 5;
    return { ipo, score };
  });
  scored.sort((a, b) => b.score - a.score);
  // Prefer at least 2 mainboard when available
  const main = scored.filter((s) => s.ipo.board === "Mainboard").map((s) => s.ipo);
  const sme = scored.filter((s) => s.ipo.board === "SME").map((s) => s.ipo);
  const out: GrowwOpenIpo[] = [];
  for (const ipo of main) {
    if (out.length >= n) break;
    out.push(ipo);
  }
  for (const ipo of sme) {
    if (out.length >= n) break;
    out.push(ipo);
  }
  return out;
}

async function callJev(input: {
  kind: string;
  subject: string;
  evidence: string;
  dependency: string | null;
  ask: string;
}): Promise<JevSummary> {
  const apiKey =
    process.env.TYPESAFE_API_KEY?.trim() ||
    process.env.JEV_API_KEY?.trim() ||
    "";
  if (!apiKey) {
    return {
      composite0to100: null,
      action: null,
      confidence: null,
      evidenceEnough: null,
      model: null,
      error: "TYPESAFE_API_KEY not set",
    };
  }

  const actionCriteria = {
    SKIP: "Skip or avoid for now",
    WATCH: "Watchlist; wait for clearer evidence",
    CONSIDER: "Consider a small IPO apply / position within risk budget",
    APPLY_OR_BUY: "Apply / buy with conviction if risk fits",
  };

  try {
    const res = await fetch("https://api.typesafe.ai/v1/systemone", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "jev-latest",
        state: {
          subject: input.subject,
          kind: input.kind,
          ask: input.ask,
          dependency: input.dependency,
          evidence: input.evidence,
          rules: [
            "Judge only from state; do not invent filings or GMP.",
            "GMP and subscription are soft signals only.",
            "Research framing only — not personalized financial advice.",
          ],
        },
        questions: {
          overall_attractiveness: {
            type: "score",
            instructions:
              "Overall opportunity attractiveness for a retail investor based only on the state.",
            criteria: [
              "Very weak / skip",
              "Weak / watch only",
              "Neutral / mixed",
              "Attractive / consider",
              "Strong / high conviction",
            ],
          },
          downside_risk: {
            type: "score",
            instructions: "Downside risk severity based only on the state.",
            criteria: [
              "Low risk",
              "Moderate risk",
              "Elevated risk",
              "High risk",
              "Severe risk",
            ],
          },
          evidence_enough: {
            type: "noul",
            instructions:
              "Is the state evidence sufficient for a high-confidence decision?",
          },
          action_frame: {
            type: "choice",
            instructions: "Best decision frame based only on the state.",
            criteria: actionCriteria,
          },
        },
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      return {
        composite0to100: null,
        action: null,
        confidence: null,
        evidenceEnough: null,
        model: null,
        error: text.slice(0, 200),
      };
    }
    const parsed = JSON.parse(text) as {
      model?: string;
      answers?: Record<string, Record<string, unknown>>;
    };
    const overall = parsed.answers?.overall_attractiveness;
    const risk = parsed.answers?.downside_risk;
    const action = parsed.answers?.action_frame;
    const enough = parsed.answers?.evidence_enough;
    const overallScore =
      typeof overall?.score === "number" ? overall.score : null;
    const riskScore = typeof risk?.score === "number" ? risk.score : null;
    const overall100 =
      overallScore != null
        ? Math.max(0, Math.min(100, (overallScore / 4) * 100))
        : null;
    const risk100 =
      riskScore != null
        ? Math.max(0, Math.min(100, 100 - (riskScore / 4) * 100))
        : null;
    let composite: number | null = null;
    if (overall100 != null && risk100 != null) {
      composite = Math.round((0.65 * overall100 + 0.35 * risk100) * 10) / 10;
    } else if (overall100 != null) {
      composite = Math.round(overall100 * 10) / 10;
    }
    return {
      composite0to100: composite,
      action: typeof action?.choice === "string" ? action.choice : null,
      confidence:
        typeof action?.confidence === "number" ? action.confidence : null,
      evidenceEnough: typeof enough?.noul === "number" ? enough.noul : null,
      model: parsed.model ?? null,
    };
  } catch (err) {
    return {
      composite0to100: null,
      action: null,
      confidence: null,
      evidenceEnough: null,
      model: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function fmtPct(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "n/a";
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

export function localUltronEnabled(): boolean {
  const flag = process.env.ULTRON_LOCAL_ASK?.trim().toLowerCase();
  if (flag === "0" || flag === "false" || flag === "off") return false;
  const remote =
    process.env.ULTRON_BASE_URL?.trim() &&
    process.env.ULTRON_ALIAS_TOKEN?.trim();
  return !remote || flag === "1" || flag === "true" || flag === "on";
}

async function buildOpenIpoReply(message: string): Promise<{
  ok: boolean;
  reply: string;
  mode: "local_pack";
}> {
  const groww = await fetchGrowwOpenIpos();
  const nifty = await fetchYahoo("^NSEI");
  const upcomingWeek = wantsUpcomingWeek(message);
  const weekEnd = endOfWeekMsIst();
  const now = Date.now();

  if (!groww.ok) {
    return {
      ok: true,
      mode: "local_pack",
      reply: [
        "Ultron_MS · IPO shortlist + market research",
        "",
        "Could not load Groww IPO data right now" +
          (groww.error ? ` (${groww.error})` : "") +
          ".",
        "Retry in a minute, or check https://groww.in/ipo directly.",
      ].join("\n"),
    };
  }

  const live = groww.items;
  // For "upcoming week": open now + issues opening/closing in next 7 days.
  const weekPool: GrowwOpenIpo[] = [];
  const seen = new Set<string>();
  for (const ipo of [
    ...live,
    ...groww.upcoming.filter(
      (u) =>
        u.openMs > 0 &&
        u.openMs <= weekEnd &&
        (u.openMs >= now || u.status === "pre_apply"),
    ),
  ]) {
    const key = ipo.searchId || ipo.symbol;
    if (seen.has(key)) continue;
    seen.add(key);
    weekPool.push(ipo);
  }

  const pool = upcomingWeek
    ? weekPool.length
      ? weekPool
      : live
    : live.length
      ? live
      : weekPool;

  if (!pool.length) {
    return {
      ok: true,
      mode: "local_pack",
      reply:
        "Ultron_MS · IPO shortlist\n\nNo open/upcoming IPOs found on Groww for this window. Check https://groww.in/ipo.",
    };
  }

  const top = shortlistOpenIpos(
    pool.filter((p) => p.status === "open").length
      ? pool.filter((p) => p.status === "open")
      : pool,
    3,
  );

  const researches = await Promise.all(
    top.map((ipo) => fetchGrowwIpoResearch(ipo.searchId)),
  );
  const newsBatches = await Promise.all(
    top.map((ipo) =>
      fetchGoogleNews(`${ipo.name} IPO India`, 4).catch(() => [] as NewsItem[]),
    ),
  );

  const researchBlocks: string[] = [];
  const evidenceParts: string[] = [
    "Source: Groww IPO dashboard + Groww company IPO pages",
    `Ask: ${message.trim()}`,
    `Nifty: ${nifty.price ?? "n/a"} (3mo ${fmtPct(nifty.returnPct)})`,
    `Window: ${upcomingWeek ? "open now + upcoming ~7 days" : "currently open"}`,
  ];

  top.forEach((ipo, idx) => {
    const r = researches[idx]!;
    const headlines = newsBatches[idx] ?? [];
    const about = r.about ? r.about.replace(/\s+/g, " ").slice(0, 280) : null;
    const finLines = r.financials.slice(0, 3).map((f) => {
      const compact = f
        .replace(/ \(₹ Cr, Groww\)/g, "")
        .replace(/(\d{4})=(-?\d+(?:\.\d+)?)/g, "$1 ₹$2 Cr");
      return `• **${compact.split(":")[0]}:** ${compact.includes(":") ? compact.slice(compact.indexOf(":") + 1).trim() : compact}`;
    });
    const block = [
      `### ${idx + 1}. ${ipo.name}`,
      `• **${ipo.board}** · ${ipo.status.replace("_", " ")}${r.sector ? ` · ${r.sector}` : ""}`,
      `• **Price:** ${ipo.priceBand}` +
        (r.issueSizeCr != null && r.issueSizeCr > 0
          ? ` · **Size:** ~₹${r.issueSizeCr.toFixed(0)} Cr`
          : ""),
      `• **Bidding:** ${ipo.openDate} → ${ipo.closeDate}`,
      `• **Subscription:** ${ipo.subscription != null ? `${Number(ipo.subscription.toFixed(2))}x` : "n/a"}` +
        (r.subscriptionBreakup.length
          ? ` (${r.subscriptionBreakup
              .filter((x) => !/^Total\b/i.test(x))
              .slice(0, 4)
              .join(" · ")})`
          : ""),
      about ? `• **Business:** ${about}${r.about && r.about.length > 280 ? "…" : ""}` : null,
      ...finLines,
      r.peers.length ? `• **Peers:** ${r.peers.slice(0, 4).join(", ")}` : null,
      r.pros[0]
        ? `• **Why it can work:** ${r.pros[0].replace(/\s+/g, " ").slice(0, 160)}…`
        : null,
      r.cons[0]
        ? `• **Key risks:** ${r.cons[0].replace(/\s+/g, " ").slice(0, 160)}…`
        : null,
      headlines[0] ? `• **News:** ${headlines[0].title}` : null,
      `• **Apply:** [${ipo.name} on Groww](${ipo.growwUrl})`,
    ].filter(Boolean) as string[];
    researchBlocks.push(block.join("\n"));
    evidenceParts.push(
      `${ipo.name}: ${r.about?.slice(0, 220) ?? "n/a"}; pros=${r.pros[0]?.slice(0, 120) ?? "n/a"}; cons=${r.cons[0]?.slice(0, 120) ?? "n/a"}; fin=${r.financials[0] ?? "n/a"}; sub=${ipo.subscription ?? "n/a"}x`,
    );
  });

  const jev = await callJev({
    kind: "ipo",
    subject: "IPO shortlist with Groww market research",
    dependency: null,
    ask: message.trim(),
    evidence: evidenceParts.join("\n"),
  });

  const frame = jev.action ?? "WATCH";
  const confidence =
    jev.evidenceEnough != null && jev.evidenceEnough < 0.35
      ? 40
      : jev.confidence != null
        ? Math.round(jev.confidence * 100)
        : 50;

  const lines: string[] = [
    `Ultron_MS · IPO shortlist + market research`,
    ``,
    `Asked: ${message.trim()}`,
    `Nifty spot: ${nifty.price ?? "n/a"} · 3mo ${fmtPct(nifty.returnPct)}`,
    `Open now: ${live.length} · Upcoming/pre-apply tracked: ${groww.upcoming.length}`,
    ``,
    `## Shortlist`,
    ...researchBlocks,
    ``,
    `## Also on the tape`,
    ...pool
      .filter((i) => !top.some((t) => t.searchId === i.searchId))
      .slice(0, 8)
      .map(
        (i) =>
          `• **${i.name}** (${i.board}) · ${i.priceBand} · ${i.openDate}→${i.closeDate} · sub ${i.subscription != null ? `${Number(i.subscription.toFixed(2))}x` : "n/a"}`,
      ),
    ``,
    `## Ranking method`,
    `• Groww open/upcoming list · prefer Mainboard · subscription as soft demand only`,
    `• Research from Groww company pages + news headlines`,
    ``,
    `## Jev Score`,
    ...(jev.error && !jev.composite0to100
      ? [`• Unavailable (${jev.error})`]
      : [
          `• **Composite:** ${jev.composite0to100 ?? "n/a"} / 100`,
          `• **Action:** ${jev.action ?? "n/a"}`,
          jev.confidence != null
            ? `• **Confidence:** ${(jev.confidence * 100).toFixed(0)}%`
            : null,
          jev.evidenceEnough != null
            ? `• **Evidence-enough:** ${jev.evidenceEnough.toFixed(2)}`
            : null,
        ].filter(Boolean) as string[]),
    ``,
    `## Decision frame`,
    `• **Frame:** ${frame}`,
    `• **Ultron confidence:** ${confidence}/100`,
    `• Read RHP before UPI approve · last-day subscription can jump`,
    ``,
    `## Layman takeaway`,
    `• Researched names: **${top.map((t) => t.name).join(", ")}**`,
    `• Not advice — size small and verify on Groww before applying`,
    ``,
    `Sources: Groww IPO + company pages + Yahoo + Google News` +
      (jev.model ? ` + TypeSafe Jev` : "") +
      `.`,
  ];

  return { ok: true, reply: lines.join("\n"), mode: "local_pack" };
}

export async function runLocalUltronAsk(message: string): Promise<{
  ok: boolean;
  reply: string;
  mode: "local_pack";
}> {
  const guess = guessSubjects(message);
  if (guess.openIpoAsk) {
    return buildOpenIpoReply(message);
  }

  const newsQueries = [
    `${guess.subject} India`,
    guess.kind === "ipo"
      ? `${guess.subject} IPO India GMP OR subscription OR DRHP`
      : `${guess.subject} stock India market share OR news`,
    "India IPO upcoming OR open",
  ];

  const newsBatches = await Promise.all(
    newsQueries.map((q) =>
      fetchGoogleNews(q, 6).catch(() => [] as NewsItem[]),
    ),
  );
  const seen = new Set<string>();
  const news: NewsItem[] = [];
  for (const batch of newsBatches) {
    for (const item of batch) {
      const key = item.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      news.push(item);
      if (news.length >= 10) break;
    }
    if (news.length >= 10) break;
  }

  const perfs = await Promise.all(guess.symbols.map((s) => fetchYahoo(s)));

  // If user mentions IPO generally, attach Groww open list context.
  let growwNote: string[] = [];
  if (guess.kind === "ipo") {
    const groww = await fetchGrowwOpenIpos();
    if (groww.ok) {
      growwNote = [
        "Groww open IPOs now:",
        ...groww.items
          .slice(0, 8)
          .map(
            (i) =>
              `- ${i.name} (${i.board}) ${i.priceBand} sub=${i.subscription ?? "n/a"}x closes ${i.closeDate}`,
          ),
      ];
    }
  }

  const evidenceParts = [
    `Subject: ${guess.subject}`,
    `Ask: ${message.trim()}`,
    guess.dependency ? `Dependency: ${guess.dependency}` : null,
    "Market tape:",
    ...perfs.map(
      (p) =>
        `- ${p.symbol}${p.shortName ? ` (${p.shortName})` : ""}: price=${p.price ?? "n/a"}, 3mo=${fmtPct(p.returnPct)}, maxDD=${fmtPct(p.maxDrawdownPct)}${p.error ? ` err=${p.error}` : ""}`,
    ),
    ...growwNote,
    "Headlines:",
    ...(news.length
      ? news.slice(0, 8).map((n, i) => `${i + 1}. ${n.title}`)
      : ["- No recent headlines fetched"]),
  ].filter(Boolean) as string[];

  const jev = await callJev({
    kind: guess.kind,
    subject: guess.subject,
    dependency: guess.dependency,
    ask: message.trim(),
    evidence: evidenceParts.join("\n"),
  });

  const frame =
    jev.action ??
    (news.length < 3 ? "WATCH" : guess.kind === "ipo" ? "WATCH" : "CONSIDER");
  const confidence =
    jev.evidenceEnough != null && jev.evidenceEnough < 0.4
      ? 35
      : jev.confidence != null
        ? Math.round(jev.confidence * 100)
        : 45;

  const lines: string[] = [
    `Ultron_MS · local decision pack`,
    ``,
    `Subject: ${guess.subject}`,
    guess.dependency ? `Dependency: ${guess.dependency}` : null,
    ``,
    `## Facts (public web)`,
    ...perfs.map(
      (p) =>
        `• ${p.symbol}: ${p.price ?? "n/a"} | 3mo ${fmtPct(p.returnPct)} | max DD ${fmtPct(p.maxDrawdownPct)}`,
    ),
    ...(growwNote.length
      ? [``, `## Groww open IPOs`, ...growwNote.slice(1).map((l) => `• ${l.replace(/^- /, "")}`)]
      : []),
    ``,
    `## Headlines`,
    ...(news.length
      ? news.slice(0, 6).map((n) => `• ${n.title}`)
      : [`• Thin news set — treat as incomplete evidence`]),
    ``,
    `## Jev Score`,
    jev.error && !jev.composite0to100
      ? `• Unavailable (${jev.error})`
      : `• Composite: ${jev.composite0to100 ?? "n/a"} / 100` +
        `\n• Action: ${jev.action ?? "n/a"}` +
        (jev.confidence != null
          ? `\n• Action confidence: ${(jev.confidence * 100).toFixed(0)}%`
          : "") +
        (jev.evidenceEnough != null
          ? `\n• Evidence-enough Noul: ${jev.evidenceEnough.toFixed(2)}`
          : "") +
        (jev.model ? `\n• Model: ${jev.model}` : ""),
    ``,
    `## Scenarios`,
    `• Bear: dependency / listing disappointment or regime risk widens drawdowns`,
    `• Base: mixed tape; wait for clearer filings/book or confirm levels`,
    `• Bull: evidence improves (customer strength, book, or trend) without new red flags`,
    ``,
    `## Decision frame`,
    `• Frame: ${frame}`,
    `• Ultron confidence: ${confidence}/100`,
    `• Falsifiers: contradictory filings, sudden customer distress, or failed Jev evidence bar`,
    ``,
    `## Layman blurb`,
    `• ${guess.subject}: public-web pack only (not advice)`,
    guess.dependency ? `• Watch the dependency: ${guess.dependency}` : null,
    `• Jev says ${frame}${jev.composite0to100 != null ? ` (score ~${jev.composite0to100})` : ""}`,
    `• GMP/hype alone is not enough — prefer evidence + risk budget`,
    ``,
    `Not personalized financial advice. Sources: Groww IPO page (when relevant) + Yahoo + Google News` +
      (jev.model ? ` + TypeSafe Jev` : "") +
      `.`,
  ].filter((l): l is string => l != null);

  return { ok: true, reply: lines.join("\n"), mode: "local_pack" };
}
