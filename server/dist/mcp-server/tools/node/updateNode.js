import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";
const colorSchema = z.object({
    r: z.number().min(0).max(1),
    g: z.number().min(0).max(1),
    b: z.number().min(0).max(1),
});
const fillSchema = z.object({
    type: z.string().describe("Paint type: SOLID, GRADIENT_LINEAR, etc."),
    color: colorSchema
        .optional()
        .describe("RGB color (0-1 range) for SOLID fills"),
    opacity: z.number().min(0).max(1).optional(),
    visible: z.boolean().optional(),
});
const strokeSchema = z.object({
    type: z.string().describe("Paint type: SOLID, GRADIENT_LINEAR, etc."),
    color: colorSchema.optional(),
    opacity: z.number().min(0).max(1).optional(),
    visible: z.boolean().optional(),
});
const effectSchema = z.object({
    type: z
        .enum(["DROP_SHADOW", "INNER_SHADOW", "LAYER_BLUR", "BACKGROUND_BLUR"])
        .describe("Effect type"),
    radius: z.number().optional().describe("Blur radius"),
    offset: z
        .object({ x: z.number(), y: z.number() })
        .optional()
        .describe("Shadow offset"),
    color: z
        .object({
        r: z.number(),
        g: z.number(),
        b: z.number(),
        a: z.number().optional(),
    })
        .optional()
        .describe("Shadow/effect color with optional alpha"),
    visible: z.boolean().optional(),
});
export function registerUpdateNodeTool(server) {
    server.tool("update_node", `Update any property on a single Figma node using raw Figma values. Only provided properties change — all others stay untouched.

**Choose the right update tool:**
- **apply_tailwind_classes** — easiest for visual restyling ("make it blue, rounded, add shadow"). Uses Tailwind syntax.
- **update_node** (this tool) — for precise, raw Figma property changes (exact x/y, specific fill objects, text edits, layout properties).
- **batch_update_nodes** — same as this tool but for 2+ nodes in one call.
- **replace_node_with_html** — when the node structure (children, nesting) needs to change entirely.

Works on ALL node types: frames, rectangles, ellipses, text, components, instances, groups, etc.

**Examples:**
- Move: { nodeId: "1:23", x: 100, y: 200 }
- Recolor: { nodeId: "1:23", fills: [{ type: "SOLID", color: { r: 1, g: 0, b: 0 } }] }
- Edit text: { nodeId: "1:23", characters: "Hello", fontSize: 24 }
- Add shadow: { nodeId: "1:23", effects: [{ type: "DROP_SHADOW", radius: 4, offset: { x: 0, y: 2 }, color: { r: 0, g: 0, b: 0, a: 0.25 } }] }

**After updating:** Use take_screenshot to verify the change visually.`, {
        nodeId: z.string().describe("The Figma node ID to update"),
        // Basic
        name: z.string().optional().describe("Rename the node"),
        visible: z.boolean().optional().describe("Show/hide the node"),
        locked: z.boolean().optional().describe("Lock/unlock the node"),
        opacity: z
            .number()
            .min(0)
            .max(1)
            .optional()
            .describe("Node opacity (0-1)"),
        blendMode: z
            .string()
            .optional()
            .describe("Blend mode (NORMAL, MULTIPLY, SCREEN, etc.)"),
        // Position & size
        x: z.number().optional().describe("X position"),
        y: z.number().optional().describe("Y position"),
        width: z.number().optional().describe("Width (uses resize)"),
        height: z.number().optional().describe("Height (uses resize)"),
        rotation: z.number().optional().describe("Rotation in degrees"),
        // Paints
        fills: z.array(fillSchema).optional().describe("Array of fill paints"),
        strokes: z
            .array(strokeSchema)
            .optional()
            .describe("Array of stroke paints"),
        strokeWeight: z.number().optional().describe("Stroke weight in pixels"),
        // Effects
        effects: z
            .array(effectSchema)
            .optional()
            .describe("Array of effects (shadows, blurs)"),
        // Corner radius
        cornerRadius: z.number().optional().describe("Uniform corner radius"),
        topLeftRadius: z.number().optional(),
        topRightRadius: z.number().optional(),
        bottomLeftRadius: z.number().optional(),
        bottomRightRadius: z.number().optional(),
        // Text
        characters: z
            .string()
            .optional()
            .describe("Text content (TEXT nodes only)"),
        fontSize: z.number().optional().describe("Font size (TEXT nodes only)"),
        fontFamily: z
            .string()
            .optional()
            .describe("Font family, e.g. 'Inter' (TEXT nodes only)"),
        fontStyle: z
            .string()
            .optional()
            .describe("Font style, e.g. 'Bold' (TEXT nodes only)"),
        textAlignHorizontal: z
            .enum(["LEFT", "CENTER", "RIGHT", "JUSTIFIED"])
            .optional()
            .describe("Horizontal text alignment"),
        textAlignVertical: z
            .enum(["TOP", "CENTER", "BOTTOM"])
            .optional()
            .describe("Vertical text alignment"),
        letterSpacing: z.number().optional().describe("Letter spacing in pixels"),
        lineHeight: z.number().optional().describe("Line height in pixels"),
        textAutoResize: z
            .enum(["NONE", "WIDTH_AND_HEIGHT", "HEIGHT", "TRUNCATE"])
            .optional()
            .describe("Text auto-resize behavior"),
        // Frame / Auto-layout
        layoutMode: z
            .enum(["NONE", "HORIZONTAL", "VERTICAL"])
            .optional()
            .describe("Auto-layout direction"),
        primaryAxisAlignItems: z
            .enum(["MIN", "CENTER", "MAX", "SPACE_BETWEEN"])
            .optional()
            .describe("Main axis alignment"),
        counterAxisAlignItems: z
            .enum(["MIN", "CENTER", "MAX"])
            .optional()
            .describe("Cross axis alignment"),
        paddingTop: z.number().optional(),
        paddingRight: z.number().optional(),
        paddingBottom: z.number().optional(),
        paddingLeft: z.number().optional(),
        itemSpacing: z
            .number()
            .optional()
            .describe("Space between auto-layout children"),
        clipsContent: z.boolean().optional().describe("Clip content overflow"),
        layoutSizingHorizontal: z.enum(["FIXED", "HUG", "FILL"]).optional(),
        layoutSizingVertical: z.enum(["FIXED", "HUG", "FILL"]).optional(),
        primaryAxisSizingMode: z.enum(["FIXED", "AUTO"]).optional(),
        counterAxisSizingMode: z.enum(["FIXED", "AUTO"]).optional(),
    }, async (params) => runFigmaCommand("update_node", params));
}
