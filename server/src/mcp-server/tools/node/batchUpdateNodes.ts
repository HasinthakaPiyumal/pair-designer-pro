import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerBatchUpdateNodesTool(server: McpServer) {
  server.tool(
    "batch_update_nodes",
    `Update properties on **multiple** Figma nodes in a single call. Each entry specifies a nodeId and properties (same fields as update_node).

**Use this instead of update_node** when modifying 2+ nodes at once — it's significantly faster.
**For restyling with Tailwind syntax:** use apply_tailwind_classes (one node at a time, but much simpler syntax).

**Example:**
{
  "updates": [
    { "nodeId": "1:23", "properties": { "fills": [{ "type": "SOLID", "color": { "r": 1, "g": 0, "b": 0 } }] } },
    { "nodeId": "1:24", "properties": { "x": 100, "y": 200 } },
    { "nodeId": "1:25", "properties": { "characters": "Updated", "fontSize": 18 } }
  ]
}

**After updating:** Use take_screenshot on the parent frame to verify all changes look correct.`,
    {
      updates: z
        .array(
          z.object({
            nodeId: z.string().describe("The Figma node ID to update"),
            properties: z
              .record(z.unknown())
              .describe(
                "Properties to update (same fields as update_node: name, x, y, width, height, fills, characters, fontSize, etc.)",
              ),
          }),
        )
        .describe("Array of node updates to apply"),
    },
    async (params) => runFigmaCommand("batch_update_nodes", params),
  );
}
