# Ultron_MS

Agent SDK project (`@grok/agent-sdk`). Display name: **Ultron_MS** (Market Share analysis).
Coverage: Indian & global equities, multi-IPO ranking, Groww holdings, weekday F&O morning email (`fno-morning-brief`, cron `55 3 * * 1-5` UTC ≈ 09:25 IST). Decision packs use `market-decision-stats` (move percentiles, option reach, IPO listing bands, cross-market) via skill `ultron-decision-pack`.
Served prompt: `bot/instructions.md`.

## Loop

```bash
agent-sdk validate --dir .
agent-sdk info --dir . --json
agent-sdk run --dir . --message "..."
agent-sdk eval --dir .
npm run check
```

Run the CLI under Node, never Bun.

## Layout

- `bot/instructions.md` is the always-on prompt. Keep it short.
- `bot/tools/<name>.ts` is one tool per file. The filename is the tool name.
- `bot/lib/` is shared code. Never discovered.
- `evals/` is filesystem evals (`evals/evals.config.ts` required).

## Do not

- Grow host TypeScript for formatting, classification, or reply composition.
- Add npm deps on a first cut. Stick to what `@grok/agent-sdk` already ships.
- Point `serve` at a parent folder during bring-up.
