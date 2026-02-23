import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerGetNodeListTool(server: McpServer) {
  server.tool(
    "get_node_list",
    `Get a flat, scannable list of nodes (id, name, type) from the current Figma page.

Use \`level\` to control how deep the traversal goes:
- \`level=1\`  — top-level frames only (direct children of the page)
- \`level=2\`  — frames + their immediate children
- \`level=N\`  — N levels deep
- \`level=-1\` — ALL descendants (full tree — use with care on large pages)

Optionally filter by \`types\` to only return specific node types (FRAME, TEXT, RECTANGLE, COMPONENT, etc.).
Optionally start from a specific \`nodeId\` to scope the scan to a subtree.

**Returns:** flat array of \`{ id, name, type, depth, parentId, parentName, width, height, x, y, childCount }\`

**Primary use case — Design Consistency Before Adding a New Page:**
1. Call \`get_node_list({ level: 1 })\` to see all existing top-level frames.
2. Pick 1-2 frames that are most visually similar to the new page you're building.
3. Call \`take_screenshot\` on those frames to study the visual style (colors, cards, typography, buttons).
4. Call \`get_node_data\` on those frames to extract exact values (fills, cornerRadius, padding, fontSize, itemSpacing).
5. Use only those extracted values in the Tailwind classes for the new page — ensuring design consistency.

**Other use cases:**
- Find a node by name when you don't have its ID.
- Audit page structure before bulk operations.
- Count how many frames/components exist before planning a layout.

**Examples:**
- Top-level frames only: \`{ level: 1 }\`
- Frames 2 levels deep: \`{ level: 2, types: ["FRAME"] }\`
- All components on page: \`{ level: -1, types: ["COMPONENT", "INSTANCE"] }\`
- Everything inside a frame: \`{ nodeId: "1:23", level: -1 }\``,
    {
      level: z
        .number()
        .int()
        .min(-1)
        .default(1)
        .describe(
          "Traversal depth. 1 = top-level only, 2 = two levels, -1 = all descendants. Default: 1.",
        ),
      nodeId: z
        .string()
        .optional()
        .describe(
          "Root node ID to start from. Defaults to the current page root.",
        ),
      types: z
        .array(z.string())
        .optional()
        .describe(
          'Optional type filter. e.g. ["FRAME","COMPONENT"]. Omit to include all types.',
        ),
    },
    async (params) => runFigmaCommand("get_node_list", params),
  );
}
