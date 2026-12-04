---
description: Use when the owner asks Ultron_MS to recommend or shortlist Indian IPOs (including multiple names in one ask) based on performance, market position, and company plans.
---

# IPO picker

## Steps

1. Call `search-indian-ipos` (add a sector focus if they named one).
2. For each serious candidate, call `research-company` **and** analyse any **key customer / parent** (e.g. vendor IPO → customer stock).
3. Call `market-decision-stats` with `ipo: { issuePrice, gmp, subscriptionTimes }` plus cross-market symbols (index, customer, USDINR/VIX).
4. Call `jev-score` with `kind: "ipo"` and a compact evidence string (issue/GMP/book soft signals, customer, listing band, risks).
5. Optionally use **growwmcp** (or another broker MCP) if connected — never invent book data. If MCP is absent, proceed with news + research + stats + Jev and say sources are public-web.
6. Rank 2–5 names with a full decision pack (not GMP-only). Groww is not required to answer “which IPOs look interesting.”

### Shortlist (per name)
- Thesis + customer/dependency map
- Financials / valuation vs peers
- Listing band (stat tool) + allotment odds note if book known
- Jev composite 0–100 + action Choice
- SWOT + bear/base/bull
- Confidence (high/med/low) + falsifiers
- Layman share blurb

### How to use this
- Verify DRHP objects, concentration, cash conversion
- GMP/subscription = soft signals only

## Rules

- Prefer evidence over excitement.
- Single-customer IPOs **must** include the customer analysis in the same reply.
- If the news set is thin, say so and recommend watch — do not pad with fake peers.
- No order placement unless explicitly requested.
