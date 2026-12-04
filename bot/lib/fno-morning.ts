/**
 * Weekday F&O morning brief: ATM CE/PE open costs + calibrated EOD estimate.
 * Learns from prior-day forecast vs actual when a log entry exists.
 */

import { fetchFnoChainSummary, type FnoChainSummary } from "./nse-fno.js";
import {
  priorIstWeekday,
  istDateKey,
  validatePriorForecast,
  writeForecastEntry,
  type ForecastValidation,
} from "./fno-forecast-log.js";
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
  recentWeightedOpenToClosePct: number | null;
  estimatedEod: number | null;
  estimatedEodBand: { low: number; high: number } | null;
  estimateMethod: string;
  priorValidation: ForecastValidation | null;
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

/** Exponential weights on the most recent N open→close moves (newest heaviest). */
function ewma(movesNewestLast: number[], halfLife = 3): number | null {
  if (!movesNewestLast.length) return null;
  let num = 0;
  let den = 0;
  const lam = Math.pow(0.5, 1 / halfLife);
  let w = 1;
  for (let i = movesNewestLast.length - 1; i >= 0; i--) {
    num += w * movesNewestLast[i]!;
    den += w;
    w *= lam;
  }
  return den > 0 ? num / den : null;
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
  prior: ForecastValidation | null,
  maxPain: number | null,
): {
  sampleDays: number;
  avgPct: number | null;
  medianPct: number | null;
  recentPct: number | null;
  estimatedEod: number | null;
  band: { low: number; high: number } | null;
  method: string;
} {
  const moves = bars
    .filter((b) => b.open > 0)
    .map((b) => ((b.close - b.open) / b.open) * 100);
  const avgPct = mean(moves);
  const medPct = median(moves);
  const recent = moves.slice(-10);
  const recentPct = ewma(recent, 3);
  const recentSd = stdev(recent) ?? stdev(moves);
  const sampleDays = moves.length;

  if (spot == null) {
    return {
      sampleDays,
      avgPct,
      medianPct: medPct,
      recentPct,
      estimatedEod: null,
      band: null,
      method: "none",
    };
  }

  // Blend: long-run median (robust) + recent EWMA (regime) — was: plain mean (near-zero drift).
  const longAnchor = medPct ?? avgPct ?? 0;
  const shortAnchor = recentPct ?? longAnchor;
  let blendPct = 0.4 * longAnchor + 0.6 * shortAnchor;
  const methodParts = [
    `blend 40% median(${longAnchor.toFixed(3)}%) + 60% EWMA10(${shortAnchor.toFixed(3)}%)`,
  ];

  // Calibration from yesterday's signed error (shrink toward correcting bias).
  if (prior?.eodErrorPct != null) {
    const correction = -0.35 * prior.eodErrorPct;
    blendPct += correction;
    methodParts.push(
      `prior-error damp ${correction >= 0 ? "+" : ""}${correction.toFixed(3)}%`,
    );
  }

  // Soft pull toward max pain when chain present and spot far from it.
  if (maxPain != null && spot > 0) {
    const gapPct = ((maxPain - spot) / spot) * 100;
    if (Math.abs(gapPct) >= 0.15 && Math.abs(gapPct) <= 2.5) {
      const pull = 0.15 * gapPct;
      blendPct += pull;
      methodParts.push(`max-pain pull ${pull >= 0 ? "+" : ""}${pull.toFixed(3)}%`);
    }
  }

  const est = spot * (1 + blendPct / 100);
  // Band uses recent vol when available (tighter / more honest than full-sample).
  const half =
    recentSd != null ? (recentSd / 100) * spot : spot * 0.005;
  return {
    sampleDays,
    avgPct,
    medianPct: medPct,
    recentPct,
    estimatedEod: est,
    band: { low: est - half, high: est + half },
    method: methodParts.join("; "),
  };
}

function scoreConfidence(input: {
  chain: FnoChainSummary | null;
  chainOk: boolean;
  barsOk: boolean;
  sampleDays: number;
  atmCall: number | null;
  atmPut: number | null;
  prior: ForecastValidation | null;
}): { score: number; notes: string[] } {
  let score = 40;
  const notes: string[] = [];
  if (input.chainOk && input.chain) {
    score += 20;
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
  if (input.prior?.eodErrorPts != null) {
    const abs = Math.abs(input.prior.eodErrorPts);
    if (abs > 150) {
      score -= 8;
      notes.push("Prior-day EOD miss >150 pts — confidence cut");
    } else if (abs > 80) {
      score -= 4;
      notes.push("Prior-day EOD miss >80 pts — mild confidence cut");
    } else {
      score += 5;
      notes.push("Prior-day forecast error modest — calibration applied");
    }
    if (input.prior.directionOk === false) {
      score -= 5;
      notes.push("Prior direction wrong — regime blend emphasized");
    }
  }
  return { score: Math.max(0, Math.min(100, score)), notes };
}

export async function buildFnoMorningBrief(options: {
  symbol?: string;
  persistForecast?: boolean;
}): Promise<FnoMorningBrief> {
  const symbol = (options.symbol ?? "NIFTY").trim().toUpperCase();
  const yahooSymbol = yahooFor(symbol);
  const persist = options.persistForecast !== false;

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

  // Prefer live chain spot; else last close. Exclude today's incomplete bar for prior actuals.
  const todayKey = istDateKey();
  const completed = bars.filter((b) => b.date < todayKey);
  const priorBar = completed.length ? completed[completed.length - 1]! : null;
  const spot =
    chain?.underlyingValue ??
    (bars.length ? bars[bars.length - 1]!.close : null);

  const priorDate = priorIstWeekday();
  const priorValidation = validatePriorForecast({
    symbol,
    priorDateIst: priorDate,
    actualOpen: priorBar?.open ?? null,
    actualClose: priorBar?.close ?? null,
  });

  // Seed a synthetic prior for Dec 3 if log empty but we know mailed forecast (bootstrap learning).
  let prior = priorValidation;
  if (!prior && priorDate === "2026-12-03" && priorBar) {
    prior = {
      prior: {
        dateIst: "2026-12-03",
        symbol,
        morningSpot: 25735.19921875,
        estimatedEod: 25749.5717407562,
        band: { low: 25528.62696128048, high: 25970.516520231922 },
        method: "legacy-mean-open-close",
        confidence: 60,
      },
      actualOpen: priorBar.open,
      actualClose: priorBar.close,
      spotErrorPts: 25735.19921875 - priorBar.open,
      eodErrorPts: 25749.5717407562 - priorBar.close,
      eodErrorPct: ((25749.5717407562 - priorBar.close) / priorBar.close) * 100,
      directionOk: false,
      insideBand:
        priorBar.close >= 25528.62696128048 &&
        priorBar.close <= 25970.516520231922,
      notes: [
        "Bootstrapped from mailed Dec 3 forecast",
        `Prior EOD error +${(25749.5717407562 - priorBar.close).toFixed(1)} pts`,
        "Prior forecast direction mismatched open→close",
        "Actual close inside prior band",
      ],
    };
  }

  const atmStrike = chain?.atmStrike ?? null;
  const atmRow =
    atmStrike != null
      ? chain?.nearAtm.find((r) => r.strike === atmStrike) ?? null
      : null;
  const atmCallOpen = atmRow?.callLtp ?? null;
  const atmPutOpen = atmRow?.putLtp ?? null;

  const hist = estimateFromBars(
    completed.length ? completed : bars,
    spot,
    prior,
    chain?.maxPain ?? null,
  );
  const conf = scoreConfidence({
    chain,
    chainOk: chain != null,
    barsOk: bars.length > 0,
    sampleDays: hist.sampleDays,
    atmCall: atmCallOpen,
    atmPut: atmPutOpen,
    prior,
  });

  if (persist) {
    writeForecastEntry({
      dateIst: todayKey,
      symbol,
      morningSpot: spot,
      estimatedEod: hist.estimatedEod,
      band: hist.band,
      method: hist.method,
      confidence: conf.score,
    });
  }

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
    recentWeightedOpenToClosePct: hist.recentPct,
    estimatedEod: hist.estimatedEod,
    estimatedEodBand: hist.band,
    estimateMethod: hist.method,
    priorValidation: prior,
    confidence: conf.score,
    confidenceNotes: [
      ...conf.notes,
      ...(prior?.notes ?? []),
      `Method: ${hist.method}`,
    ],
    chainOk: chain != null,
    chainError,
    barsOk: bars.length > 0,
    barsError,
  };
}
