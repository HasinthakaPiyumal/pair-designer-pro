import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runFigmaCommand } from "../helpers.js";

export function registerGetSelectionTool(server: McpServer) {
  server.tool(
    "get_selection",
    `Return the currently selected node(s) in Figma — their id, name, type, position, and size.

Use when the user says "this element", "the selected node", or references what they have selected in Figma.

**After receiving this tool's result:**
- Use the returned nodeId(s) with take_screenshot, get_node_data, update_node, apply_tailwind_classes, or delete_node.
- If nothing is selected: use get_node_list({ level: 1 }) to scan the page or search_components_by_name to find nodes by name.`,
    {},
    async () => runFigmaCommand("get_selection"),
  );
}
