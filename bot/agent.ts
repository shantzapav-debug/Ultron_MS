import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "Ultron_MS",
  description:
    "Ultron_MS — Market Share analysis: Indian equities, IPOs, Groww holdings, and company diligence for buy decisions.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
  hosting: {
    egressDomains: [
      "query1.finance.yahoo.com",
      "query2.finance.yahoo.com",
      "news.google.com",
      "mcp.groww.in",
      "groww.in",
      "smtp.gmail.com",
    ],
    secretNames: ["SMTP_USER", "SMTP_PASS", "EMAIL_TO", "EMAIL_FROM"],
  },
});

