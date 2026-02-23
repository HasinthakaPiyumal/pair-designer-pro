import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerDeleteNodeTool(server: McpServer) {
  server.tool(
    "delete_node",
    `Permanently remove a Figma node and all its children.

**Warning:** This is irreversible. Use clone_node first if you might need the node later.

**After deleting:** Use take_screenshot on the parent frame to verify the remaining layout is correct.`,
    {
      nodeId: z.string().describe("The node ID to permanently delete"),
    },
    async (params) => runFigmaCommand("delete_node", params),
  );
}
