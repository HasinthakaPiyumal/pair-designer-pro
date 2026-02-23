import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";
export function registerDrawVectorTool(server) {
    server.tool("draw_vector", `Draw a vector shape on the Figma canvas. Supports SVG markup or raw SVG path data.

**Placement:** Use x/y to position the vector. Optionally specify a parentId to place it inside an existing frame.

**Draw & Replace:** Provide \`replaceNodeId\` to replace an existing node with the new vector.
The new vector inherits the replaced node's position, size, and parent. The original node is removed.

**Two input modes (use one):**

1. **SVG string** (recommended): Provide full \`<svg>…</svg>\` markup via \`svgContent\`.
   Figma will parse it natively, preserving strokes, fills, multi-path shapes, circles, rects, etc.

2. **Raw path data**: Provide a single SVG \`d\` attribute string via \`vectorPaths\`.
   Creates a basic VectorNode with optional fill/stroke.

**Size:** Width and height default to the SVG's intrinsic size. Override them with \`width\`/\`height\`.

**Examples:**
- SVG icon at position:
  { svgContent: "<svg width='24' height='24' viewBox='0 0 24 24' …>…</svg>", x: 100, y: 200 }
- Raw path with fill:
  { vectorPaths: "M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z", width: 24, height: 24, fillColor: { r: 0.2, g: 0.4, b: 0.3 } }
- Place inside a frame:
  { svgContent: "<svg …>…</svg>", parentId: "1:50", x: 0, y: 0 }
- Replace an existing node with a new vector:
  { svgContent: "<svg …>…</svg>", replaceNodeId: "1:42" }`, {
        svgContent: z
            .string()
            .optional()
            .describe("Full SVG markup string (e.g. '<svg …>…</svg>'). Preferred over vectorPaths for multi-shape or complex vectors."),
        vectorPaths: z
            .string()
            .optional()
            .describe("Raw SVG path 'd' attribute data (e.g. 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z'). Used when svgContent is not provided."),
        name: z
            .string()
            .optional()
            .describe("Name for the vector node. Defaults to 'Vector'."),
        x: z.number().optional().describe("X position on canvas (default 0)"),
        y: z.number().optional().describe("Y position on canvas (default 0)"),
        width: z.number().optional().describe("Width to resize the vector to"),
        height: z.number().optional().describe("Height to resize the vector to"),
        parentId: z
            .string()
            .optional()
            .describe("Parent frame/group node ID. If provided, the vector is appended inside this node and x/y are relative to the parent."),
        fillColor: z
            .object({
            r: z.number().min(0).max(1).describe("Red 0-1"),
            g: z.number().min(0).max(1).describe("Green 0-1"),
            b: z.number().min(0).max(1).describe("Blue 0-1"),
            a: z
                .number()
                .min(0)
                .max(1)
                .optional()
                .describe("Alpha 0-1, default 1"),
        })
            .optional()
            .describe("Solid fill color (RGBA 0-1). Applied to the vector/path."),
        strokeColor: z
            .object({
            r: z.number().min(0).max(1).describe("Red 0-1"),
            g: z.number().min(0).max(1).describe("Green 0-1"),
            b: z.number().min(0).max(1).describe("Blue 0-1"),
            a: z
                .number()
                .min(0)
                .max(1)
                .optional()
                .describe("Alpha 0-1, default 1"),
        })
            .optional()
            .describe("Stroke color (RGBA 0-1). Applied to a basic vector path."),
        strokeWeight: z
            .number()
            .optional()
            .describe("Stroke thickness in pixels (default 1)"),
        opacity: z
            .number()
            .min(0)
            .max(1)
            .optional()
            .describe("Node opacity 0-1 (default 1)"),
        replaceNodeId: z
            .string()
            .optional()
            .describe("If provided, the newly created vector replaces the node with this ID. " +
            "The new vector inherits the replaced node's position (x/y), size (width/height), and parent. " +
            "The original node is removed after replacement. " +
            "When set, explicit x/y/width/height/parentId params are ignored in favour of the replaced node's values."),
    }, async (params) => runFigmaCommand("draw_vector", params));
}
