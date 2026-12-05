---
description: Use when the owner enters a company name (India or global, e.g. Nvidia) from a tip or recommendation and wants market share, plans, dependency map, and whether to consider buying. Pair with ultron-decision-pack for decision-grade asks.
---

# Company diligence (tip → decision)

## Steps

1. Call `research-company` with the exact name they gave.
2. If a broker MCP is connected and they ask about holdings/buy on that broker, check it. If not connected, skip quietly and stay on public research — still give the full diligence answer.
3. Call `search-market-news` or rely on research-company news for competition and plans.
4. Optionally delegate to `news-desk` / `price-desk` for depth.
5. For a buy/watch/skip ask, call `jev-score` (`kind: "stock"`) with assembled evidence, then reply as:

### What it is
- Business in one short paragraph

### Market share / competition
- Only with evidence; otherwise say “not evidenced in sources”

### Performance
- Listed: price/return/drawdown from tools
- Unlisted / IPO: say so; use financial/news context only

### Future plans
- Expansion, products, fundraising, regulation — cite headlines/sources

### Decision framing
- Buy / watch / skip frames + **Jev composite** + main risks + what would change your mind

## Rules

- Do not invent market-share percentages.
- Do not place Groww orders unless they explicitly ask.
- Keep Ultron_MS framing — Market Share analysis, not hype.
