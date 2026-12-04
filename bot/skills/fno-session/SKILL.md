---
name: fno-session
description: Intraday / EOD NSE F&O levels — spot, PCR, max pain, OI walls, ATM CE/PE.
---

# F&O session levels

Use when the owner asks for Nifty/Bank Nifty (or equity) option levels, end-of-day bias, or morning ATM premiums.

## Tools

1. Prefer `fno-morning` for the weekday morning pack (ATM open costs + historical EOD estimate + confidence).
2. Use `analyse-fno-chain` for a raw chain snapshot anytime.
3. Call `market-decision-stats` with `option` (strike, side, daysToExpiry) for **empirical reach rate** + hist-vol normal approx, plus Nifty move percentiles and cross-market (VIX/USDINR).
4. For manage/hold/trim asks, call `jev-score` with `kind: "fno"` and a compact evidence string (spot, strike, reach stats, PCR/max pain, regime).
5. Use `send-fno-morning-email` only when they ask to email the brief (or the schedule runs).

## Reply shape

1. **Facts** — spot, expiry, ATM, CE/PE LTP, PCR, max pain, walls
2. **Stats** — 1/3/5/10-day move percentiles; strike distance vs ATM implied move; reach probability
3. **Jev Score** — composite + action frame when a position decision is asked
4. **Regime** — index trend, VIX/USDINR if available
5. **Confidence** — score + why (NSE block lowers confidence)
6. **Frame** — not advice; note method limits (sample hist ≠ forecast)

Never invent OI or premiums. If NSE fails, say so and fall back to Yahoo spot/history + `market-decision-stats`.
