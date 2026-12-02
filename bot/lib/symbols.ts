/** Symbol resolution for India (.NS/.BO) and global (US bare) tickers. */

import { looksLikeSymbol, resolveHolding } from "./holdings.js";

export function candidateSymbols(query: string): string[] {
  const holding = resolveHolding(query);
  if (holding?.symbols?.length) return [...holding.symbols];

  const raw = query.trim();
  if (!raw) return [];

  if (looksLikeSymbol(raw)) {
    const sym = raw.toUpperCase();
    if (/\.(NS|BO|NY|NASDAQ|O)$/i.test(sym) || sym.includes("=") || sym.startsWith("^")) {
      return [sym];
    }
    return [sym, `${sym}.NS`, `${sym}.BO`];
  }

  const compact = raw.toUpperCase().replace(/\s+/g, "");
  return [compact, `${compact}.NS`, `${compact}.BO`];
}
