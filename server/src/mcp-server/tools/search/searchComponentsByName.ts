import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerSearchComponentsByNameTool(server: McpServer) {
  server.tool(
    "search_components_by_name",
    `Search the entire Figma document for nodes whose name matches a string (case-insensitive substring). Returns matching nodes with name, nodeId, type, and page.

**Use this when** you know part of a node's name and need its ID.
**For broader page scanning:** prefer get_node_list({ level: 1 }) to see all top-level frames, or get_node_list({ level: -1 }) for a full inventory.

**After receiving this tool's result:**
- Use found nodeIds with get_node_data, take_screenshot, update_node, or delete_node.
- If no results: verify spelling or use get_node_list to browse the page tree.`,
    {
      name: z.string().describe("The name (or partial name) to search for"),
    },
    async (params) => runFigmaCommand("search_components_by_name", params),
  );
}
