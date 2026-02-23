import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerGetNodeDataTool(server: McpServer) {
  server.tool(
    "get_node_data",
    `Fetch **all properties** of a single Figma node by ID. Returns comprehensive JSON: dimensions, fills, strokes, effects, layout, text content, and shallow children.

**Use this when** you need exact property values (fills, cornerRadius, fontSize, padding) before modifying a node or extracting style for design consistency.
**For finding a node first:** use get_node_list or search_components_by_name.
**For visual inspection:** prefer take_screenshot — it reveals layout issues that JSON alone may miss.

**After receiving this tool's result:**
- Use properties to inform update_node, apply_tailwind_classes, or ui_design calls.
- If the node has children, call get_node_data on individual children for deeper inspection.`,
    {
      nodeId: z.string().describe("The Figma node ID to inspect"),
    },
    async (params) => runFigmaCommand("get_node_data", params),
  );
}
