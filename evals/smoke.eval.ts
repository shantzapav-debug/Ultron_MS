import { defineEval, includes } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description:
    "Company tip diligence must call research-company.",
  async test(t) {
    await t.send(
      "Someone recommended Vodafone Idea. Analyse it for market share and whether I should consider buying.",
    );
    t.succeeded();
    t.calledTool("research-company");
    t.check(t.reply, includes(/Ultron_MS|IDEA|Vodafone|market|watch|buy|skip|risk/i));
  },
});
