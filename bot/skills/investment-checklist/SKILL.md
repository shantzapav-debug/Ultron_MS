---
description: Use when judging how Groww holdings (VI, MoneyView, or any future stock) are behaving — thesis, risk, catalysts, hold/trim/add framing.
---

# Investment checklist (owned holdings)

Load this when the owner asks how a position is behaving, whether to hold/trim/add, or wants a holdings brief.

## Steps

1. Prefer a connected broker MCP (**growwmcp** or other) for qty, avg price, and P&L. If none is connected: invite connect once, or use a user paste / named tickers + public charts/news. Do not block the checklist.
2. Call `get-stock-performance` for listed names (default `3mo` unless asked).
3. Call `search-market-news` for catalysts and market-share context.
4. Delegate to `price-desk` / `news-desk` when depth helps.
5. Structure: snapshot → what changed → behaviour read → decision framing.

## Rules

- Never invent prices, filings, or market-share numbers.
- MoneyView unlisted → say so; ask for vehicle/ticker.
- No Groww orders unless explicitly asked this turn.
