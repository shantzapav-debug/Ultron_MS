---
description: Use when the owner asks Ultron_MS to recommend or shortlist Indian IPOs (including multiple names in one ask) based on performance, market position, and company plans.
---

# IPO picker

## Steps

1. Call `search-indian-ipos` (add a sector focus if they named one).
2. For each serious candidate name you can extract, call `research-company`.
3. Optionally use **growwmcp** if it exposes IPO/order books — never invent book data.
4. Rank 2–5 names with:

### Shortlist
For each: thesis in 2–3 lines, market-share/competitive angle, plans, key risks, confidence (high/med/low)

### How to use this
- What the owner should verify next (DRHP, peers, valuations)
- GMP/subscription from headlines = soft signal only

## Rules

- Prefer evidence over excitement.
- If the news set is thin, say so and recommend watch — do not pad with fake peers.
- No order placement unless explicitly requested.
