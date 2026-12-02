---
name: fno-session
description: Intraday / EOD NSE F&O levels — spot, PCR, max pain, OI walls, ATM CE/PE.
---

# F&O session levels

Use when the owner asks for Nifty/Bank Nifty (or equity) option levels, end-of-day bias, or morning ATM premiums.

## Tools

1. Prefer `fno-morning` for the weekday morning pack (ATM open costs + historical EOD estimate + confidence).
2. Use `analyse-fno-chain` for a raw chain snapshot anytime.
3. Use `send-fno-morning-email` only when they ask to email the brief (or the schedule runs).

## Reply shape

1. **Facts** — spot, expiry, ATM, CE/PE LTP, PCR, max pain, walls
2. **Estimate** — open→close history → estimated EOD + band
3. **Confidence** — score + why it is high/low (NSE block lowers confidence)
4. **Frame** — not advice; note when chain fetch failed

Never invent OI or premiums. If NSE fails, say so and fall back to Yahoo spot/history only.
