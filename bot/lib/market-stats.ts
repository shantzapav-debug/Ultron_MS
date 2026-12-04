/**
 * Lightweight statistical helpers for Ultron decision packs.
 * Evidence only — model owns the buy/watch/skip frame.
 */

import { fetchDailyBars, type DailyBar } from "./yahoo.js";

export type PercentileBand = {
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
};

export type MoveStats = {
  symbol: string;
  sampleDays: number;
  horizonDays: number;
  meanPct: number | null;
  medianPct: number | null;
  stdevPct: number | null;
  percentiles: PercentileBand | null;
  /** Rough share of samples finishing above a target % move */
  hitRateAbovePct: number | null;
};

export type OptionReachStats = {
  spot: number;
  strike: number;
  side: "CE" | "PE";
  daysToExpiry: number;
  distancePts: number;
  distancePct: number;
  /** Empirical multi-day close-to-close hit rate toward the strike */
  empiricalReachRate: number | null;
  sampleWindows: number;
  /** Normal approx using historical daily vol * sqrt(days); not BS full pricing */
  approxReachProb: number | null;
  histDailyVolPct: number | null;
};

function mean(nums: number[]): number | null {
  if (!nums.length) return null;
  return nums.reduce((s, n) => s + n, 0) / nums.length;
}

function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function stdev(nums: number[]): number | null {
  if (nums.length < 2) return null;
  const m = mean(nums)!;
  const v = nums.reduce((s, n) => s + (n - m) ** 2, 0) / (nums.length - 1);
  return Math.sqrt(v);
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return NaN;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  const w = idx - lo;
  return sorted[lo]! * (1 - w) + sorted[hi]! * w;
}

function percentilesOf(nums: number[]): PercentileBand | null {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  return {
    p10: percentile(sorted, 0.1),
    p25: percentile(sorted, 0.25),
    p50: percentile(sorted, 0.5),
    p75: percentile(sorted, 0.75),
    p90: percentile(sorted, 0.9),
  };
}

/** Approximate standard normal CDF (Abramowitz & Stegun 26.2.17). */
export function normCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

export function rollingCloseMoves(
  bars: DailyBar[],
  horizonDays: number,
): number[] {
  const moves: number[] = [];
  for (let i = 0; i + horizonDays < bars.length; i++) {
    const from = bars[i]!.close;
    const to = bars[i + horizonDays]!.close;
    if (from > 0) moves.push(((to - from) / from) * 100);
  }
  return moves;
}

export function summarizeMoves(
  symbol: string,
  bars: DailyBar[],
  horizonDays: number,
  hitAbovePct?: number,
): MoveStats {
  const moves = rollingCloseMoves(bars, horizonDays);
  const hitRateAbovePct =
    hitAbovePct == null || !moves.length
      ? null
      : moves.filter((m) => m >= hitAbovePct).length / moves.length;
  return {
    symbol,
    sampleDays: bars.length,
    horizonDays,
    meanPct: mean(moves),
    medianPct: median(moves),
    stdevPct: stdev(moves),
    percentiles: percentilesOf(moves),
    hitRateAbovePct,
  };
}

export function optionReachFromBars(
  bars: DailyBar[],
  options: {
    spot: number;
    strike: number;
    side: "CE" | "PE";
    daysToExpiry: number;
  },
): OptionReachStats {
  const { spot, strike, side, daysToExpiry } = options;
  const distancePts = strike - spot;
  const distancePct = spot > 0 ? (distancePts / spot) * 100 : 0;
  const neededPct = side === "CE" ? distancePct : -distancePct;

  const moves = rollingCloseMoves(bars, Math.max(1, daysToExpiry));
  const empiricalReachRate = moves.length
    ? moves.filter((m) => (side === "CE" ? m >= neededPct : m <= -neededPct))
        .length / moves.length
    : null;

  const dailyRets = bars
    .slice(0, -1)
    .map((b, i) => {
      const next = bars[i + 1]!;
      return b.close > 0 ? Math.log(next.close / b.close) : null;
    })
    .filter((x): x is number => x != null && Number.isFinite(x));
  const dailyVol = stdev(dailyRets.map((r) => r * 100));
  const horizonVol =
    dailyVol != null ? dailyVol * Math.sqrt(Math.max(1, daysToExpiry)) : null;

  let approxReachProb: number | null = null;
  if (horizonVol != null && horizonVol > 0) {
    // P(S_T > K) ≈ 1 - Φ( (ln(K/S)) / σ ) with zero drift for conservative CE reach
    const z = Math.log(strike / spot) / (horizonVol / 100);
    approxReachProb = side === "CE" ? 1 - normCdf(z) : normCdf(z);
  }

  return {
    spot,
    strike,
    side,
    daysToExpiry,
    distancePts,
    distancePct,
    empiricalReachRate,
    sampleWindows: moves.length,
    approxReachProb,
    histDailyVolPct: dailyVol,
  };
}

export async function loadMoveStats(options: {
  yahooSymbol: string;
  range?: string;
  horizons?: number[];
}): Promise<{
  bars: DailyBar[];
  byHorizon: MoveStats[];
  error: string | null;
}> {
  const horizons = options.horizons ?? [1, 3, 5, 10];
  try {
    const bars = await fetchDailyBars({
      symbol: options.yahooSymbol,
      range: options.range ?? "1y",
    });
    return {
      bars,
      byHorizon: horizons.map((h) => summarizeMoves(options.yahooSymbol, bars, h)),
      error: null,
    };
  } catch (err) {
    return {
      bars: [],
      byHorizon: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Simple IPO listing scenario band from GMP + uncertainty haircut. */
export function ipoListingScenarios(input: {
  issuePrice: number;
  gmp: number | null;
  subscriptionTimes: number | null;
}): {
  bear: number;
  base: number;
  bull: number;
  gmpImplied: number | null;
  notes: string[];
} {
  const { issuePrice, gmp, subscriptionTimes } = input;
  const notes: string[] = [];

  // Soft demand bump: very high books often support listing, but with wide error bars.
  let demandBump = 0;
  if (subscriptionTimes != null) {
    if (subscriptionTimes >= 40) demandBump = 0.03;
    else if (subscriptionTimes >= 20) demandBump = 0.015;
    else if (subscriptionTimes < 5) demandBump = -0.02;
    notes.push(
      `Subscription ${subscriptionTimes.toFixed(1)}x → demand bump ${(demandBump * 100).toFixed(1)}%`,
    );
  }

  if (gmp == null) {
    notes.push("No GMP — band anchored at issue with wide uncertainty");
    return {
      bear: issuePrice * (0.9 + demandBump),
      base: issuePrice * (1.0 + demandBump),
      bull: issuePrice * (1.12 + demandBump),
      gmpImplied: null,
      notes,
    };
  }

  const gmpVal = gmp;
  const gmpImplied = issuePrice + gmpVal;
  // Haircut GMP by ~25% for base (grey market overstates often); bear = issue-ish; bull = GMP + small.
  notes.push("Base applies ~25% haircut to GMP (unofficial, mean-reverting)");
  const base = issuePrice + gmpVal * 0.75 + issuePrice * demandBump;
  const bear = Math.min(issuePrice * 1.02, issuePrice + gmpVal * 0.25);
  const bull = issuePrice + gmpVal * 1.1 + issuePrice * demandBump;
  return { bear, base, bull, gmpImplied, notes };
}
