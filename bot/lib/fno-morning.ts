/**
 * Weekday F&O morning brief: ATM CE/PE open costs + historical EOD estimate.
 */

import { fetchFnoChainSummary, type FnoChainSummary } from "./nse-fno.js";
import { fetchDailyBars, type DailyBar } from "./yahoo.js";

export type FnoMorningBrief = {
  symbol: string;
  yahooSymbol: string;
  asOfIst: string;
  spot: number | null;
  expiry: string | null;
  atmStrike: number | null;
  atmCallOpen: number | null;
  atmPutOpen: number | null;
  pcrOi: number | null;
  maxPain: number | null;
  callWall: { strike: number; oi: number } | null;
  putWall: { strike: number; oi: number } | null;
  historySampleDays: number;
  avgOpenToClosePct: number | null;
  medianOpenToClosePct: number | null;
  estimatedEod: number | null;
  estimatedEodBand: { low: number; high: number } | null;
  confidence: number;
  confidenceNotes: string[];
  chainOk: boolean;
  chainError: string | null;
  barsOk: boolean;
  barsError: string | null;
};

const INDEX_YAHOO: Record<string, string> = {
  NIFTY: "^NSEI",
  BANKNIFTY: "^NSEBANK",
  FINNIFTY: "^CNXFIN",
  MIDCPNIFTY: "^NSEMDCP50",
};

function yahooFor(symbol: string): string {
  const sym = symbol.trim().toUpperCase();
  return INDEX_YAHOO[sym] ?? `${sym}.NS`;
}

function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function mean(nums: number[]): number | null {
  if (!nums.length) return null;
  return nums.reduce((s, n) => s + n, 0) / nums.length;
}

function stdev(nums: number[]): number | null {
  if (nums.length < 2) return null;
  const m = mean(nums)!;
  const v = nums.reduce((s, n) => s + (n - m) ** 2, 0) / (nums.length - 1);
  return Math.sqrt(v);
}

function istStamp(d = new Date()): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

function estimateFromBars(
  bars: DailyBar[],
  spot: number | null,
): {
  sampleDays: number;
  avgPct: number | null;
  medianPct: number | null;
  estimatedEod: number | null;
  band: { low: number; high: number } | null;
} {
  const moves = bars
    .filter((b) => b.open > 0)
    .map((b) => ((b.close - b.open) / b.open) * 100);
  const avgPct = mean(moves);
  const medPct = median(moves);
  const sd = stdev(moves);
  const sampleDays = moves.length;
  if (spot == null || avgPct == null) {
    return {
      sampleDays,
      avgPct,
      medianPct: medPct,
      estimatedEod: null,
      band: null,
    };
  }
  const est = spot * (1 + avgPct / 100);
  const half = sd != null ? (sd / 100) * spot : spot * 0.005;
  return {
    sampleDays,
    avgPct,
    medianPct: medPct,
    estimatedEod: est,
    band: { low: est - half, high: est + half },
  };
}

function scoreConfidence(input: {
  chain: FnoChainSummary | null;
  chainOk: boolean;
  barsOk: boolean;
  sampleDays: number;
  atmCall: number | null;
  atmPut: number | null;
}): { score: number; notes: string[] } {
  let score = 40;
  const notes: string[] = [];
  if (input.chainOk && input.chain) {
    score += 25;
    notes.push("NSE option chain loaded");
  } else {
    notes.push("NSE option chain unavailable — premiums may be missing");
  }
  if (input.barsOk && input.sampleDays >= 20) {
    score += 20;
    notes.push(`${input.sampleDays} daily bars for open→close history`);
  } else if (input.barsOk) {
    score += 10;
    notes.push(`Only ${input.sampleDays} daily bars — thin history`);
  } else {
    notes.push("Yahoo daily bars failed");
  }
  if (input.atmCall != null && input.atmPut != null) {
    score += 10;
    notes.push("ATM CE/PE LTP present");
  } else {
    notes.push("ATM CE/PE LTP incomplete");
  }
  if (input.chain?.pcrOi != null) {
    score += 5;
    notes.push(`PCR OI ${input.chain.pcrOi.toFixed(2)}`);
  }
  return { score: Math.max(0, Math.min(100, score)), notes };
}

export async function buildFnoMorningBrief(options: {
  symbol?: string;
}): Promise<FnoMorningBrief> {
  const symbol = (options.symbol ?? "NIFTY").trim().toUpperCase();
  const yahooSymbol = yahooFor(symbol);

  let chain: FnoChainSummary | null = null;
  let chainError: string | null = null;
  try {
    chain = await fetchFnoChainSummary({ symbol, nearAtmCount: 5 });
  } catch (err) {
    chainError = err instanceof Error ? err.message : String(err);
  }

  let bars: DailyBar[] = [];
  let barsError: string | null = null;
  try {
    bars = await fetchDailyBars({ symbol: yahooSymbol, range: "3mo" });
  } catch (err) {
    barsError = err instanceof Error ? err.message : String(err);
  }

  const spot =
    chain?.underlyingValue ??
    (bars.length ? bars[bars.length - 1]!.close : null);
  const atmStrike = chain?.atmStrike ?? null;
  const atmRow =
    atmStrike != null
      ? chain?.nearAtm.find((r) => r.strike === atmStrike) ?? null
      : null;
  const atmCallOpen = atmRow?.callLtp ?? null;
  const atmPutOpen = atmRow?.putLtp ?? null;

  const hist = estimateFromBars(bars, spot);
  const conf = scoreConfidence({
    chain,
    chainOk: chain != null,
    barsOk: bars.length > 0,
    sampleDays: hist.sampleDays,
    atmCall: atmCallOpen,
    atmPut: atmPutOpen,
  });

  return {
    symbol,
    yahooSymbol,
    asOfIst: istStamp(),
    spot,
    expiry: chain?.expiry ?? null,
    atmStrike,
    atmCallOpen,
    atmPutOpen,
    pcrOi: chain?.pcrOi ?? null,
    maxPain: chain?.maxPain ?? null,
    callWall: chain?.callWall ?? null,
    putWall: chain?.putWall ?? null,
    historySampleDays: hist.sampleDays,
    avgOpenToClosePct: hist.avgPct,
    medianOpenToClosePct: hist.medianPct,
    estimatedEod: hist.estimatedEod,
    estimatedEodBand: hist.band,
    confidence: conf.score,
    confidenceNotes: conf.notes,
    chainOk: chain != null,
    chainError,
    barsOk: bars.length > 0,
    barsError,
  };
}
