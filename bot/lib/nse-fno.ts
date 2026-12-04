/**
 * NSE index/equity option-chain summary: spot, PCR, max pain, OI walls.
 */

export type FnoStrikeRow = {
  strike: number;
  callOi: number;
  putOi: number;
  callChgOi: number;
  putChgOi: number;
  callLtp: number | null;
  putLtp: number | null;
};

export type FnoChainSummary = {
  symbol: string;
  underlyingValue: number | null;
  expiry: string | null;
  expiries: string[];
  asOf: string | null;
  totalCallOi: number;
  totalPutOi: number;
  pcrOi: number | null;
  maxPain: number | null;
  callWall: { strike: number; oi: number } | null;
  putWall: { strike: number; oi: number } | null;
  atmStrike: number | null;
  nearAtm: FnoStrikeRow[];
  source: "nse";
};

type NseRecord = {
  strikePrice?: number;
  CE?: {
    openInterest?: number;
    changeinOpenInterest?: number;
    lastPrice?: number;
  };
  PE?: {
    openInterest?: number;
    changeinOpenInterest?: number;
    lastPrice?: number;
  };
};

type NseChainBody = {
  records?: {
    expiryDates?: string[];
    underlyingValue?: number;
    timestamp?: string;
    data?: NseRecord[];
  };
  filtered?: {
    data?: NseRecord[];
    CE?: { totOI?: number };
    PE?: { totOI?: number };
  };
};

const INDEX_SET = new Set([
  "NIFTY",
  "BANKNIFTY",
  "FINNIFTY",
  "MIDCPNIFTY",
  "NIFTYNXT50",
]);

function normalizeSymbol(symbol: string): string {
  return symbol.trim().toUpperCase().replace(/\s+/g, "");
}

function endpointFor(symbol: string): string {
  const sym = normalizeSymbol(symbol);
  if (INDEX_SET.has(sym)) {
    return `https://www.nseindia.com/api/option-chain-indices?symbol=${encodeURIComponent(sym)}`;
  }
  return `https://www.nseindia.com/api/option-chain-equities?symbol=${encodeURIComponent(sym)}`;
}

async function nseSession(): Promise<{
  cookie: string;
  headers: Record<string, string>;
}> {
  const headers: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    Accept: "application/json,text/plain,*/*",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: "https://www.nseindia.com/option-chain",
  };
  const warm = await fetch("https://www.nseindia.com/option-chain", {
    headers: { ...headers, Accept: "text/html" },
    redirect: "follow",
  });
  const raw =
    typeof warm.headers.getSetCookie === "function"
      ? warm.headers.getSetCookie()
      : [];
  const cookie =
    raw.map((c) => c.split(";")[0]).join("; ") ||
    warm.headers
      .get("set-cookie")
      ?.split(",")
      .map((p) => p.split(";")[0].trim())
      .join("; ") ||
    "";
  return { cookie, headers };
}

function computeMaxPain(rows: FnoStrikeRow[]): number | null {
  if (!rows.length) return null;
  let bestStrike = rows[0]!.strike;
  let bestPain = Number.POSITIVE_INFINITY;
  for (const pivot of rows) {
    let pain = 0;
    for (const row of rows) {
      if (row.strike < pivot.strike) {
        pain += (pivot.strike - row.strike) * row.callOi;
      } else if (row.strike > pivot.strike) {
        pain += (row.strike - pivot.strike) * row.putOi;
      }
    }
    if (pain < bestPain) {
      bestPain = pain;
      bestStrike = pivot.strike;
    }
  }
  return bestStrike;
}

export async function fetchFnoChainSummary(options: {
  symbol: string;
  expiry?: string;
  nearAtmCount?: number;
}): Promise<FnoChainSummary> {
  const symbol = normalizeSymbol(options.symbol);
  const { cookie, headers } = await nseSession();
  const res = await fetch(endpointFor(symbol), {
    headers: {
      ...headers,
      ...(cookie ? { Cookie: cookie } : {}),
    },
  });
  if (!res.ok) {
    throw new Error(`NSE option-chain HTTP ${res.status} for ${symbol}`);
  }

  const body = (await res.json()) as NseChainBody;
  const expiries = body.records?.expiryDates ?? [];
  const expiry =
    options.expiry && expiries.includes(options.expiry)
      ? options.expiry
      : (expiries[0] ?? null);

  const data =
    (body.filtered?.data?.length
      ? body.filtered.data
      : body.records?.data) ?? [];

  const byStrike = new Map<number, FnoStrikeRow>();
  for (const rec of data) {
    const strike = rec.strikePrice;
    if (strike == null || !Number.isFinite(strike)) continue;
    const row = byStrike.get(strike) ?? {
      strike,
      callOi: 0,
      putOi: 0,
      callChgOi: 0,
      putChgOi: 0,
      callLtp: null,
      putLtp: null,
    };
    if (rec.CE) {
      row.callOi = rec.CE.openInterest ?? row.callOi;
      row.callChgOi = rec.CE.changeinOpenInterest ?? row.callChgOi;
      row.callLtp = rec.CE.lastPrice ?? row.callLtp;
    }
    if (rec.PE) {
      row.putOi = rec.PE.openInterest ?? row.putOi;
      row.putChgOi = rec.PE.changeinOpenInterest ?? row.putChgOi;
      row.putLtp = rec.PE.lastPrice ?? row.putLtp;
    }
    byStrike.set(strike, row);
  }

  const rows = [...byStrike.values()].sort((a, b) => a.strike - b.strike);
  const totalCallOi =
    body.filtered?.CE?.totOI ?? rows.reduce((s, r) => s + r.callOi, 0);
  const totalPutOi =
    body.filtered?.PE?.totOI ?? rows.reduce((s, r) => s + r.putOi, 0);
  const pcrOi = totalCallOi > 0 ? totalPutOi / totalCallOi : null;

  let callWall: FnoChainSummary["callWall"] = null;
  let putWall: FnoChainSummary["putWall"] = null;
  for (const row of rows) {
    if (!callWall || row.callOi > callWall.oi) {
      callWall = { strike: row.strike, oi: row.callOi };
    }
    if (!putWall || row.putOi > putWall.oi) {
      putWall = { strike: row.strike, oi: row.putOi };
    }
  }

  const spot = body.records?.underlyingValue ?? null;
  let atmStrike: number | null = null;
  if (spot != null && rows.length) {
    atmStrike = rows.reduce(
      (best, row) =>
        Math.abs(row.strike - spot) < Math.abs(best - spot) ? row.strike : best,
      rows[0]!.strike,
    );
  }

  const near = options.nearAtmCount ?? 7;
  let nearAtm: FnoStrikeRow[] = rows;
  if (atmStrike != null) {
    const idx = rows.findIndex((r) => r.strike === atmStrike);
    if (idx >= 0) {
      const half = Math.floor(near / 2);
      nearAtm = rows.slice(Math.max(0, idx - half), idx + half + 1);
    }
  }

  return {
    symbol,
    underlyingValue: spot,
    expiry,
    expiries,
    asOf: body.records?.timestamp ?? null,
    totalCallOi,
    totalPutOi,
    pcrOi,
    maxPain: computeMaxPain(rows),
    callWall,
    putWall,
    atmStrike,
    nearAtm,
    source: "nse",
  };
}
