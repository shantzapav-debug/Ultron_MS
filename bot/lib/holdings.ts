/** Known aliases for the owner's Indian holdings. */

export type HoldingAlias = {
  label: string;
  symbols: string[];
  listed: boolean;
  notes: string;
};

const HOLDINGS: Record<string, HoldingAlias> = {
  vi: {
    label: "Vodafone Idea (Vi)",
    symbols: ["IDEA.NS", "IDEA.BO"],
    listed: true,
    notes: "NSE/BSE ticker IDEA. Telecom operator.",
  },
  "vodafone idea": {
    label: "Vodafone Idea (Vi)",
    symbols: ["IDEA.NS", "IDEA.BO"],
    listed: true,
    notes: "NSE/BSE ticker IDEA. Telecom operator.",
  },
  idea: {
    label: "Vodafone Idea (Vi)",
    symbols: ["IDEA.NS", "IDEA.BO"],
    listed: true,
    notes: "NSE/BSE ticker IDEA. Telecom operator.",
  },
  moneyview: {
    label: "MoneyView",
    symbols: [],
    listed: false,
    notes:
      "MoneyView (Whizdm Finance) is typically not listed on NSE/BSE. Ask the owner for the exact ticker, exchange, or vehicle (unlisted / fund / other) if they hold exposure.",
  },
};

export function resolveHolding(query: string): HoldingAlias | null {
  const key = query.trim().toLowerCase();
  if (HOLDINGS[key]) return HOLDINGS[key];

  // Longer aliases first so "moneyview" wins over the substring "vi".
  const aliases = Object.keys(HOLDINGS).sort((a, b) => b.length - a.length);
  for (const alias of aliases) {
    const holding = HOLDINGS[alias]!;
    const asWord = new RegExp(
      `(^|[^a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`,
      "i",
    );
    if (asWord.test(key) || holding.label.toLowerCase() === key) {
      return holding;
    }
  }

  return null;
}

export function looksLikeSymbol(query: string): boolean {
  return /^[A-Z0-9.-]{1,20}$/i.test(query.trim());
}
