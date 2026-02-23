import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendToFigma } from "../../../plugin-server/index.js";
import { imageResult, textResult } from "../helpers.js";

export function registerTakeScreenshotTool(server: McpServer) {
  server.tool(
    "take_screenshot",
    `Capture a PNG screenshot of a Figma node (or current selection). Returns base64 PNG for visual analysis.

**When to use:**
- After ANY creation or modification (ui_design, update_node, apply_tailwind_classes, replace_node_with_html, batch_update_nodes) — always screenshot to verify.
- When the user reports visual bugs — screenshot the frame to diagnose.
- During Phase 0 of design planning — screenshot reference frames to study their style.
- During Phase 4 review — screenshot each screen and compare to references.

**After receiving this tool's result:**
- If the screenshot reveals issues, pick the right fix tool:
  • **apply_tailwind_classes** — quickest for restyling (colors, spacing, borders, shadows) using Tailwind syntax
  • **update_node** — for precise property changes (position, size, specific fills, text content)
  • **batch_update_nodes** — same as update_node but for 2+ nodes at once
  • **replace_node_with_html** — when the structure/layout itself needs to change (add/remove children)
- Then take_screenshot again to verify the fix.
- If the screenshot looks correct, proceed or present to the user.`,
    {
      nodeId: z
        .string()
        .optional()
        .describe(
          "The Figma node ID to screenshot. If omitted, screenshots the current selection.",
        ),
      scale: z
        .number()
        .min(0.5)
        .max(4)
        .optional()
        .describe(
          "Export scale factor (default: 1). Use 2 for retina-quality screenshots.",
        ),
    },
    async (params) => {
      try {
        const result = (await sendToFigma(
          "take_screenshot",
          params,
          30_000,
        )) as {
          success: boolean;
          base64?: string;
          nodeId?: string;
          name?: string;
          type?: string;
          width?: number;
          height?: number;
          error?: string;
        };

        if (!result.success || !result.base64) {
          return textResult({
            success: false,
            error:
              result.error ?? "Screenshot failed — no image data returned.",
            hint: "Ensure a valid nodeId is provided or a node is selected in Figma.",
          });
        }

        const summary = JSON.stringify({
          success: true,
          nodeId: result.nodeId,
          name: result.name,
          type: result.type,
          width: result.width,
          height: result.height,
          message:
            "Screenshot captured successfully. Analyze the image for visual correctness — check layout, colors, spacing, alignment, and text rendering.",
        });

        return imageResult(result.base64, "image/png", summary);
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        return textResult({
          success: false,
          error: errMsg,
          hint: "Screenshot capture failed. Verify the Figma plugin connection and that the target node exists.",
        });
      }
    },
  );
}
