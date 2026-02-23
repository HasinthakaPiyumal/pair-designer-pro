import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerCloneNodeTool(server: McpServer) {
  server.tool(
    "clone_node",
    `Duplicate (clone) any Figma node. The clone inherits all properties, children, and styles of the original.

Optionally reposition the clone or place it inside a different parent frame.

**Examples:**
- Simple clone: { nodeId: "1:23" }
- Clone + rename + reposition: { nodeId: "1:23", name: "Hero Card Copy", x: 200, y: 300 }
- Clone into a different frame: { nodeId: "1:23", parentId: "1:50", name: "Settings Row" }

**After cloning:** Use take_screenshot on the parent frame to verify the clone is positioned correctly. Use update_node or apply_tailwind_classes on the clone's new ID to customize it.`,
    {
      nodeId: z.string().describe("The Figma node ID to clone"),
      name: z
        .string()
        .optional()
        .describe("Optional name to apply to the cloned node"),
      x: z.number().optional().describe("X position for the clone"),
      y: z.number().optional().describe("Y position for the clone"),
      parentId: z
        .string()
        .optional()
        .describe(
          "Target parent node ID. If omitted, the clone is placed in the same parent as the original.",
        ),
    },
    async (params) => runFigmaCommand("clone_node", params),
  );
}
