import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendToFigma } from "../../../plugin-server/index.js";
import { textResult } from "../helpers.js";
import { parseHtmlToFigmaTree } from "../uiDesign/parser/htmlTailwindParser.js";

export function registerReplaceNodeWithHtmlTool(server: McpServer) {
  server.tool(
    "replace_node_with_html",
    `Remove an existing node and rebuild it from new HTML/Tailwind code at the same position and parent.

**Choose the right update tool:**
- **apply_tailwind_classes** — for restyling without changing structure (colors, sizing, spacing).
- **update_node** — for changing specific raw properties (text content, exact fills, position).
- **replace_node_with_html** (this tool) — when the node's **structure** (children, nesting, layout) needs to change entirely.

**Required naming rules (same as ui_design):**
- Every HTML element MUST have a \`name\` attribute.

**Examples:**
- Replace a card: { nodeId: "1:23", name: "New Card", htmlTailwindCode: "<div name='Card' class='bg-white rounded-xl p-6 flex flex-col gap-4 w-80'>...</div>" }
- Replace a button: { nodeId: "1:55", name: "Primary Button", htmlTailwindCode: "<button name='Btn' class='bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold'>Get Started</button>" }

**After replacing:** Use take_screenshot on the new nodeId to verify.`,
    {
      nodeId: z
        .string()
        .describe("The Figma node ID to replace. It will be removed."),
      name: z
        .string()
        .min(1)
        .describe("Name for the new root node (replaces the old node's name)."),
      htmlTailwindCode: z
        .string()
        .describe("New HTML/Tailwind code to use as the replacement."),
    },
    async (params) => {
      try {
        // Parse HTML → Figma tree on the server
        const tree = parseHtmlToFigmaTree(params.htmlTailwindCode);

        // Delegate replacement to the client (60s timeout for complex trees)
        const result = await sendToFigma(
          "replace_node_with_html",
          {
            nodeId: params.nodeId,
            name: params.name,
            tree,
          },
          60_000,
        );

        const r = result as Record<string, unknown>;
        if (r.error) {
          return textResult(`Error: ${r.error}`);
        }

        return textResult(
          `Replaced node successfully.\n` +
            `Old nodeId: ${params.nodeId}\n` +
            `New nodeId: ${r.nodeId}\n` +
            `Name: ${r.name}\n` +
            `Position: (${r.x}, ${r.y})\n\n` +
            `Use take_screenshot on nodeId "${r.nodeId}" to verify the result.`,
        );
      } catch (err) {
        return textResult(
          `Failed to replace node: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    },
  );
}
