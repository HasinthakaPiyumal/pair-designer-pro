import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";
import { mapTailwindClasses } from "../uiDesign/parser/tailwindMapper.js";

export function registerApplyTailwindClassesTool(server: McpServer) {
  server.tool(
    "apply_tailwind_classes",
    `Restyle an existing Figma node using Tailwind CSS classes — the **easiest way** to change visual properties.

The classes are parsed into Figma properties and merged onto the node (only mapped properties change; everything else stays untouched).

**Choose the right update tool:**
- **apply_tailwind_classes** (this tool) — best for visual restyling: colors, sizing, padding, borders, shadows, typography. Easiest syntax.
- **update_node** — for precise raw Figma values (exact x/y/rotation, fill objects, specific text content edits).
- **replace_node_with_html** — when the node structure (children, nesting) needs to change entirely.

**Supported classes:**
Colors: bg-blue-500, bg-white, text-white, border-gray-300, bg-gradient-to-r from-pink-500 to-purple-600
Size: w-64, h-32, w-full, w-[320px], h-screen
Spacing: p-4, px-6, py-2, gap-4, gap-[12px]
Layout: flex, flex-col, items-center, justify-between, flex-wrap
Border: border, border-2, rounded-lg, rounded-full, border-dashed
Typography: text-xl, font-bold, text-center, uppercase, underline, leading-tight
Effects: shadow-lg, shadow-xl, blur-lg, backdrop-blur-md, opacity-50
Position: absolute, relative, top-4, right-0, inset-0
Visibility: hidden

**Examples:**
- Restyle: { nodeId: "1:23", classes: "bg-blue-600 rounded-xl shadow-lg" }
- Text: { nodeId: "1:23", classes: "text-white text-xl font-bold text-center" }
- Size: { nodeId: "1:23", classes: "w-full h-64" }

**After styling:** Use take_screenshot to verify.`,
    {
      nodeId: z.string().describe("The Figma node ID to style"),
      classes: z
        .string()
        .describe(
          "Space-separated Tailwind utility classes to apply (e.g. 'bg-blue-500 rounded-lg text-white font-bold')",
        ),
    },
    async ({ nodeId, classes }) => {
      // Parse Tailwind → FigmaProperties on the server side
      const tokens = classes.trim().split(/\s+/).filter(Boolean);
      const figmaProps = mapTailwindClasses(tokens);

      // Delegate to the client's update_node command, passing parsed properties
      return runFigmaCommand("apply_tailwind_classes", {
        nodeId,
        figmaProps,
        rawClasses: classes,
      });
    },
  );
}
