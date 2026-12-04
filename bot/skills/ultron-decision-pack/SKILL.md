---
name: ultron-decision-pack
description: All-rounded Ultron decision analysis — company + key customer/peers + macros/F&O stats + scenario bands. Use for IPO, stock tip, or “should I apply/hold” asks.
---

# Ultron decision pack (mandatory when the owner needs a decision)

Never answer with a single lens (only GMP, only SWOT, or only one ticker). Build a **decision pack**.

## Always cover (when relevant)

1. **Subject** — business, financials, valuation, IPO objects / use of proceeds  
2. **Dependency map** — key customer, supplier, or parent (e.g. Matangi → JK Tyre)  
3. **Peers / alternatives** — at least one listed peer or substitute  
4. **Market regime** — Nifty (or relevant index) trend, VIX/USDINR if available  
5. **Statistical bands** — call `market-decision-stats` for move percentiles, option reach, IPO listing scenarios  
6. **Jev Score** — call `jev-score` after facts/stats; report composite 0–100 + action Choice + confidence  
7. **F&O overlay** — if index/options involved: `fno-morning` / `analyse-fno-chain` + reach stats  
8. **Scenarios** — bear / base / bull with rough % and what would falsify each  
9. **Decision frame** — consider / watch / skip (or hold / trim / add) + Ultron confidence 0–100 (+ Jev composite)  
10. **Shareable layman blurb** — 5–8 bullets the owner can forward

## Tools

- `market-decision-stats` — percentiles, option reach, IPO listing band, cross-market tape  
- `jev-score` — TypeSafe Jev calibrated second opinion on the assembled evidence  
- `research-company` / `get-stock-performance` / `search-market-news`  
- `search-indian-ipos` / `analyse-fno-chain` / `fno-morning`  
- Broker MCP (Groww etc.) **only if connected** and holdings matter  
- Otherwise public tools are enough for IPO / company / index packs  

## Rules

- GMP and subscription = soft signals only; say so.  
- Stats are sample-based; say sample size and method limits.  
- Do not invent filings, OI, or premiums.  
- If a single-customer / single-index dependency exists, analyse that dependency **in the same reply**.  
- **Open F&O positions** count as decision asks — full pack required (regime + reach stats + cross-market + manage frame).  
- **“Today’s analysis”** = full pack for the session’s open items (index + owner positions + pending IPOs), not a recycled one-liner.  
- Explicitly reuse prior owner feedback in this chat (e.g. Matangi→JK, stats required); do not drop it the next day.  
- No Groww / no MCP → still ship the pack from internet tools; invite MCP once for holdings depth.  
- Pass **only verified tool facts** into `jev-score` `evidence` (numbers, headlines, stat bands). If Jev is unavailable (missing key), say so and continue with Ultron frame only.  
- If Jev `evidenceEnough` Noul is low, prefer **watch** and state the gap.
