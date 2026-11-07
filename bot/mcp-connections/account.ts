import { defineConnection } from "@grok/agent-sdk/connections";

/**
 * Only the finance connector from the signed-in Cursor account.
 * Broad account MCP (Gmail/Drive/etc.) blocks local serve on auth prompts.
 */
export default defineConnection({
  cursorAccount: true,
  advertiseTools: true,
  optional: true,
  servers: ["user-Finance-xai", "Finance-xai"],
});
