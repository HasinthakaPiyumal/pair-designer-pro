import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerReorderNodeTool(server: McpServer) {
  server.tool(
    "reorder_node",
    `Change the position of a node in its parent's stacking/layout order, or move it to a different parent.

Use this tool to:
- **Reorder in z-order / auto-layout**: Bring to front, send to back, move up/down by one step, or jump to a specific index.
- **Reparent**: Move the node into a different frame/group while optionally setting its position.

**Order actions:**
- \`"front"\` — bring to very front (top of stack / last in auto-layout)
- \`"back"\` — send to very back (bottom of stack / first in auto-layout)
- \`"forward"\` — move one step toward the front
- \`"backward"\` — move one step toward the back
- \`"index"\` — jump to a specific child index (requires \`index\` parameter)

**Examples:**
- Bring to front: { nodeId: "1:23", action: "front" }
- Send behind sibling: { nodeId: "1:23", action: "backward" }
- Place at exact index: { nodeId: "1:23", action: "index", index: 2 }
- Reparent into another frame: { nodeId: "1:23", parentId: "1:5" }
- Reparent + reorder: { nodeId: "1:23", parentId: "1:5", action: "front" }

**After reordering:** Use take_screenshot on the parent frame to verify the visual stacking order.`,
    {
      nodeId: z.string().describe("The Figma node ID to reorder"),
      action: z
        .enum(["front", "back", "forward", "backward", "index"])
        .optional()
        .describe("Reorder action to perform"),
      index: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe(
          'Target child index when action is "index". 0 = bottom/back, higher = further front.',
        ),
      parentId: z
        .string()
        .optional()
        .describe(
          "Move the node into this parent frame/group. If omitted, stays in current parent.",
        ),
      x: z.number().optional().describe("New x position after reparenting"),
      y: z.number().optional().describe("New y position after reparenting"),
    },
    async (params) => runFigmaCommand("reorder_node", params),
  );
}
