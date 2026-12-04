/**
 * Persist / read prior F&O morning forecasts for next-day validation.
 * File is local evidence only (gitignored via .cache if under project cache).
 */

import fs from "node:fs";
import path from "node:path";

export type ForecastLogEntry = {
  dateIst: string;
  symbol: string;
  morningSpot: number | null;
  estimatedEod: number | null;
  band: { low: number; high: number } | null;
  method: string;
  confidence: number;
};

export type ForecastValidation = {
  prior: ForecastLogEntry;
  actualOpen: number | null;
  actualClose: number | null;
  spotErrorPts: number | null;
  eodErrorPts: number | null;
  eodErrorPct: number | null;
  directionOk: boolean | null;
  insideBand: boolean | null;
  notes: string[];
};

const DEFAULT_PATH = path.join(process.cwd(), ".cache", "fno-forecast-log.json");

function ensureDir(file: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
}

export function istDateKey(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function readForecastLog(
  file = DEFAULT_PATH,
): Record<string, ForecastLogEntry> {
  try {
    if (!fs.existsSync(file)) return {};
    return JSON.parse(fs.readFileSync(file, "utf8")) as Record<
      string,
      ForecastLogEntry
    >;
  } catch {
    return {};
  }
}

export function writeForecastEntry(
  entry: ForecastLogEntry,
  file = DEFAULT_PATH,
  options?: { overwrite?: boolean },
): void {
  ensureDir(file);
  const all = readForecastLog(file);
  const key = `${entry.dateIst}:${entry.symbol}`;
  // Keep the first same-day snapshot (morning mail) unless overwrite is forced.
  if (all[key] && options?.overwrite !== true) return;
  all[key] = entry;
  fs.writeFileSync(file, JSON.stringify(all, null, 2), "utf8");
}

export function validatePriorForecast(options: {
  symbol: string;
  actualOpen: number | null;
  actualClose: number | null;
  priorDateIst: string;
  file?: string;
}): ForecastValidation | null {
  const all = readForecastLog(options.file);
  const prior = all[`${options.priorDateIst}:${options.symbol}`];
  if (!prior) return null;

  const notes: string[] = [];
  const spotErrorPts =
    prior.morningSpot != null && options.actualOpen != null
      ? prior.morningSpot - options.actualOpen
      : null;
  const eodErrorPts =
    prior.estimatedEod != null && options.actualClose != null
      ? prior.estimatedEod - options.actualClose
      : null;
  const eodErrorPct =
    eodErrorPts != null && options.actualClose
      ? (eodErrorPts / options.actualClose) * 100
      : null;

  let directionOk: boolean | null = null;
  if (
    prior.morningSpot != null &&
    prior.estimatedEod != null &&
    options.actualOpen != null &&
    options.actualClose != null
  ) {
    const pred = Math.sign(prior.estimatedEod - prior.morningSpot);
    const act = Math.sign(options.actualClose - options.actualOpen);
    directionOk = pred === 0 || act === 0 ? null : pred === act;
    if (directionOk === false) {
      notes.push("Prior forecast direction mismatched open→close");
    }
  }

  let insideBand: boolean | null = null;
  if (prior.band && options.actualClose != null) {
    insideBand =
      options.actualClose >= prior.band.low &&
      options.actualClose <= prior.band.high;
    if (!insideBand) notes.push("Actual close outside prior ±1σ band");
    else notes.push("Actual close inside prior band");
  }

  if (eodErrorPts != null) {
    notes.push(
      `Prior EOD error ${eodErrorPts >= 0 ? "+" : ""}${eodErrorPts.toFixed(1)} pts` +
        (eodErrorPct != null ? ` (${eodErrorPct.toFixed(2)}%)` : ""),
    );
  }

  return {
    prior,
    actualOpen: options.actualOpen,
    actualClose: options.actualClose,
    spotErrorPts,
    eodErrorPts,
    eodErrorPct,
    directionOk,
    insideBand,
    notes,
  };
}

/** Previous IST calendar weekday (skips Sat/Sun only). */
export function priorIstWeekday(from = new Date()): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  let t = from.getTime();
  for (let i = 0; i < 7; i++) {
    t -= 24 * 60 * 60 * 1000;
    const d = new Date(t);
    const wd = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
    }).format(d);
    if (wd !== "Sat" && wd !== "Sun") return fmt.format(d);
  }
  return fmt.format(from);
}
