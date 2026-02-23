import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerGetPageNodesTool(server: McpServer) {
  server.tool(
    "get_page_nodes",
    `Get the **nested tree** of the current Figma page (or a subtree from a specific node). Returns recursive parent-child structure with id, name, type, position, size, visibility, and children.

**Use this when** you need to understand parent-child nesting or the structural hierarchy of a design.
**Prefer get_node_list** when you just need a flat inventory of nodes (faster to scan, supports type filtering).

**Examples:**
- Full page (2 levels):  { }
- Deeper scan:  { depth: 4 }
- Subtree of a frame:  { nodeId: "1:23", depth: 3 }

**After receiving this tool's result:**
- Use returned nodeIds with update_node, get_node_data, apply_tailwind_classes, take_screenshot, delete_node, etc.
- If childCount > 0 but no children array, increase depth or call again on that specific node.`,
    {
      nodeId: z
        .string()
        .optional()
        .describe(
          "Root node ID to start traversal from. Defaults to the current page.",
        ),
      depth: z
        .number()
        .min(1)
        .max(10)
        .optional()
        .describe("How many levels deep to traverse (default: 2, max: 10)"),
    },
    async (params) => runFigmaCommand("get_page_nodes", params),
  );
}
