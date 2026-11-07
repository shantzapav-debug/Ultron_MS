import { defineConnection } from "@grok/agent-sdk/connections";

/**
 * Groww portfolio + market MCP via mcp-remote (OAuth in browser on first connect).
 * Callback port 52155 is Groww's documented mcp-remote client id/port, not a secret.
 */
export default defineConnection({
  command: "npx",
  args: [
    "-y",
    "mcp-remote@0.1.18",
    "https://mcp.groww.in/mcp",
    "52155",
  ],
  advertiseTools: true,
  optional: true,
});
