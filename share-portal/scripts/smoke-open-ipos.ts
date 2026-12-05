import { fetchGrowwOpenIpos, runLocalUltronAsk } from "../lib/ultron-local.ts";

async function main() {
  const g = await fetchGrowwOpenIpos();
  console.log(
    "groww",
    g.ok,
    g.items.length,
    g.items.map((i) => `${i.name}|${i.board}|${i.subscription}`),
  );
  const r = await runLocalUltronAsk(
    "Tell me 3 IPOs to invest which is open to buy now?",
  );
  console.log(r.reply);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
