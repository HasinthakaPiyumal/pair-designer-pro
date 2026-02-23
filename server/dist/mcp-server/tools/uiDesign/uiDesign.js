import { z } from "zod";
import { sendToFigma } from "../../../plugin-server/index.js";
import { textResult } from "../helpers.js";
import { parseHtmlToFigmaTree } from "./parser/htmlTailwindParser.js";
export function registerUiDesignTool(server) {
    server.tool("ui_design", `Convert HTML/Tailwind code into Figma nodes. Parses the provided HTML with Tailwind CSS classes and creates corresponding Figma frames, text nodes, shapes, and auto-layouts.

**MANDATORY PREREQUISITE — Design System & Variables:**
Before calling this tool, you MUST have completed these steps in order:
1. Call get_design_system (pass the user's prefix if known) — check the result:
   - If found: true → note the prefix from the guide. Proceed to step 2.
   - If collectionExists: true (but found: false) → a DesignSystem/{prefix} collection already exists. SKIP steps 2-3, go DIRECTLY to step 4.
   - If both false → STOP, ask the user for (a) whether to copy or generate a design guide, and (b) what style prefix to use. NEVER invent a prefix.
2. Call save_design_variables (with prefix, and collectionSuffix if applicable) — persists tokens from FIGMA_AI_DESIGN_GUIDE into Figma native Variables. Variables are stored as "{prefix}/{variableName}" in the "DesignSystem/{prefix}" collection.
3. Call get_design_variables (with same prefix and collectionSuffix) — retrieves the saved tokens map.
4. If you skipped to here via collectionExists: true, call get_design_variables with the prefix to retrieve the token map.
- Use ONLY the token values returned by get_design_variables in the Tailwind classes. Never invent colors, radii, fonts, or spacing — every value must come from the design system variables.
- If the design system doesn't specify a value, ask the user before proceeding.

**ABSOLUTE RULE — Design Variable Usage + Color Variable Binding (STRICTLY ENFORCED, ZERO EXCEPTIONS):**

Before writing ANY HTML you MUST possess the complete token map from get_design_variables (with the correct prefix). Then apply EVERY rule below — a missing data-var-* attribute or an invented color is a CRITICAL ERROR.

1. **Map every color to a design variable FIRST.** For each bg, text, border, or shadow color in your design, find the matching token from get_design_variables. If no token matches, use the CLOSEST available token. NEVER use generic Tailwind palette colors (bg-blue-500, text-gray-700, etc.) — ONLY use literal hex values from design variables via bg-[#HEX], text-[#HEX], border-[#HEX].

2. **ALWAYS attach data-var-* attributes for color variable binding.** This is NON-NEGOTIABLE. Every element that uses a design-system color MUST have the corresponding data-var-* attribute so Figma binds the native Variable (enabling global theme changes):
   - \`data-var-fill="tokenName"\` — for background/fill colors (bg-[#HEX])
   - \`data-var-text="tokenName"\` — for text colors (text-[#HEX])
   - \`data-var-stroke="tokenName"\` — for border/stroke colors (border-[#HEX])
   The tokenName is the EXACT key from the tokens map (e.g. "primaryColor", "backgroundColor"). Both bare names and prefixed names ("myapp/primaryColor") work.

3. **Both the Tailwind class AND the data-var-* attribute are required together.** The Tailwind class provides the fallback color value; the data-var-* attribute binds the Figma Variable. Never omit either one.

4. **Non-color tokens:** border radius → exact class from tokens; spacing/padding/gap → exact value from tokens; font → exact fontFamily/fontSize from tokens; shadow → exact class from tokens.

5. **Planning step (mandatory):** Before generating HTML for any section, write an internal list: "Colors I will use: bg → backgroundColor (#111827) data-var-fill=backgroundColor, text → textColor (#F9FAFB) data-var-text=textColor, border → borderColor (#27272A) data-var-stroke=borderColor, accent → primaryColor (#6366F1) data-var-fill=primaryColor …" — then generate the HTML using ONLY those mapped values.

**CORRECT example** (tokens: primaryColor=#6366F1, bgColor=#09090B, surfaceColor=#18181B, textColor=#FAFAFA, mutedText=#A1A1AA, borderColor=#27272A):
\`\`\`html
<div name="Card" class="bg-[#18181B] rounded-xl p-6 flex flex-col gap-3 border border-[#27272A]" data-var-fill="surfaceColor" data-var-stroke="borderColor">
  <h3 name="Title" class="text-[#FAFAFA] text-lg font-bold" data-var-text="textColor">Product Name</h3>
  <p name="Desc" class="text-[#A1A1AA] text-sm" data-var-text="mutedText">Short description here</p>
  <button name="CTA" class="bg-[#6366F1] text-[#FAFAFA] px-4 py-2 rounded-lg" data-var-fill="primaryColor" data-var-text="textColor">Buy Now</button>
</div>
\`\`\`
**WRONG — NEVER do this:** \`<div class="bg-gray-900 text-white">\` (no hex values, no data-var-*, uses generic Tailwind palette)

**STRICT INCREMENTAL BUILD RULE — NEVER generate a full page in one call:**
Building a page MUST follow this strict incremental workflow:
1. **Create the parent frame FIRST** — one ui_design call that creates ONLY the outer page/screen frame (empty or with minimal wrapper). Record the returned nodeId.
2. **Add sections one-by-one** — for each major section (header, hero, content, sidebar, footer, etc.), make a SEPARATE ui_design call with:
   - \`targetNodeId\` set to the parent frame's nodeId
   - \`position: "inside"\` to append as a child
3. **All content MUST be children of the parent frame** — never create sections as separate top-level frames floating outside the parent. Every section, card, row, and component must live INSIDE the parent frame.
4. **Verify after each section** — call take_screenshot on the parent frame after adding each section to confirm layout and design consistency.
5. **Never batch entire pages** — if the page has 5 sections, make at least 5 separate ui_design calls (one per section), each with position: "inside" targeting the parent.

Why: Large single-call HTML often causes timeouts, parsing errors, and layout issues. Incremental building is more reliable and allows verification at each step.

**Required naming rules:**
- Always provide the tool parameter \`name\` — it becomes the root Figma node name.
- **Every HTML element MUST have a \`name\` attribute** with a clear, semantic component name. This \`name\` attribute becomes the Figma layer name for that node.
- Example: \`<div name="Header" class="flex ..."><p name="Title">Hello</p></div>\`

**Native Figma primitives via \`data-type\` attribute:**
Add \`data-type\` to any element to create native Figma shapes instead of frames:
- \`data-type="rect"\` → Rectangle  
- \`data-type="ellipse"\` or \`"circle"\` → Ellipse  
- \`data-type="line"\` → Line  
- \`data-type="star"\` → Star (default 5 points)  
- \`data-type="polygon"\` → Polygon (default 3 sides)  
- \`data-type="vector"\` → Vector (custom SVG path)  
- \`data-type="component"\` → Reusable component (has children)  
- \`data-type="instance"\` → Instance of a component (needs \`data-component-key\`)

**Primitive data attributes:**
- \`data-points="N"\` — point/side count for star/polygon
- \`data-inner-radius="0.38"\` — star inner radius ratio (0-1)
- \`data-path="M0 0 L100 100"\` — SVG path data for vector
- \`data-component-key="..."\` — component key for instances
- \`data-stroke-weight="2"\` — stroke weight
- \`data-arc-start\`, \`data-arc-end\`, \`data-arc-inner-radius\` — ellipse arc control
- \`data-var-fill="tokenName"\` — bind background/fill to a Figma color variable
- \`data-var-text="tokenName"\` — bind text color to a Figma color variable
- \`data-var-stroke="tokenName"\` — bind border/stroke to a Figma color variable

**Tag auto-mapping:** \`<hr>\` → Line, \`<svg>\` → Vector (if no data-type set)

**Examples (always use data-var-* with design system hex values):**
\`\`\`html
<div name="Card" class="bg-[#18181B] rounded-lg p-4 flex flex-col gap-2 w-80 border border-[#27272A]" data-var-fill="surfaceColor" data-var-stroke="borderColor">
  <div name="Avatar" data-type="ellipse" class="bg-[#6366F1] w-12 h-12" data-var-fill="primaryColor"></div>
  <p name="Username" class="text-[#FAFAFA]" data-var-text="textColor">John Doe</p>
  <hr name="Divider" class="w-full" data-stroke-weight="1" />
  <div name="Star-Rating" data-type="star" data-points="5" data-inner-radius="0.38" class="w-6 h-6 bg-[#F59E0B]" data-var-fill="starColor"></div>
</div>
\`\`\`

**Current Engine Constraints:**
- Supported tags: <div>, <span>, <p>, <h1>-<h6>, <button>, <section>, <header>, <footer>, <nav>, <ul>, <li>, <hr>, <svg>, <img>
- Supported Tailwind classes:
  • Colors: bg-{color}-{shade}[/{opacity}], text-{color}-{shade}[/{opacity}], border-{color}-{shade}[/{opacity}], bg-white, bg-black, bg-transparent, text-white, text-black
  • Sizing: w-{n}, w-full, w-screen, w-auto, w-px, h-{n}, h-full, h-screen, h-auto, h-px, min-w-{n}, max-w-{n}, min-h-{n}, max-h-{n}, aspect-square, aspect-video, aspect-[W/H]
  • Layout: flex, flex-col, flex-row, flex-wrap, flex-nowrap, flex-1, flex-auto, flex-none, grid, grid-cols-{n}, inline-flex, inline-block, block, hidden
  • Spacing: p-{n}, px-{n}, py-{n}, pt/pr/pb/pl-{n}, m-{n}, mx-{n}, my-{n}, mt/mr/mb/ml-{n}, gap-{n}, gap-x-{n}, gap-y-{n}, space-x-{n}, space-y-{n}
  • Alignment: items-center/start/end/stretch/baseline, justify-center/start/end/between/around/evenly, self-center/start/end/stretch
  • Border: rounded, rounded-{size}, rounded-full, rounded-none, rounded-t/r/b/l-{size}, border, border-{n}, border-dashed, border-dotted
  • Typography: text-xs/sm/base/lg/xl/2xl/3xl/4xl/5xl, font-thin/light/normal/medium/semibold/bold/extrabold/black, italic, underline, line-through, no-underline, uppercase, lowercase, capitalize, normal-case, text-left/center/right/justify, leading-{n}, tracking-{n}, line-clamp-{n}, truncate
  • Effects: opacity-{n}, shadow-sm/md/lg/xl/2xl/none, shadow-{color}-{shade}[/{opacity}], blur-sm/md/lg/xl/2xl/3xl, backdrop-blur-{size}
  • Gradients: bg-gradient-to-{t/r/b/l/tr/tl/br/bl}, from-{color}-{shade}[/{opacity}], via-{color}-{shade}[/{opacity}], to-{color}-{shade}[/{opacity}]
  • Positioning: relative, absolute, inset-{n}, top-{n}, right-{n}, bottom-{n}, left-{n}, z-{n}
  • Overflow: overflow-hidden, overflow-visible, overflow-scroll, overflow-auto
- Grid is simulated via nested auto-layout frames
- **Absolute positioning + auto-layout:** When an element uses \`absolute\` positioning inside an auto-layout parent (flex/flex-col), the parser sets Figma-native \`layoutPositioning: "ABSOLUTE"\` on the child node. Absolute children float freely over auto-layout siblings without disrupting them. Constraints are automatically set based on offsets: \`top-N left-N\` → pin to top-left, \`right-N\` → pin to right, \`bottom-N\` → pin to bottom, etc. Just use \`absolute top-N right-N\` as normal.
- No image rendering — use colored placeholder divs or data-type="ellipse" for avatars
- **NEVER use emojis (🏠📦👥 etc.) as icons.** Emojis render as text characters in Figma, not as clean vector icons.
- For icons, use **inline \`<svg>\` elements** with proper SVG path markup (e.g. \`<svg name="Icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3"/></svg>\`).
- If the exact SVG path is unknown, use a small colored rectangle or circle as an **icon placeholder**: \`<div name="Icon-Placeholder" data-type="rect" class="bg-gray-400 w-5 h-5 rounded"></div>\`

**Design consistency rule — when other frames exist on the page:**
Before writing the HTML, call get_design_variables to get the latest tokens. Then call get_node_list({ level: 1 }) to see existing frames. Screenshot and inspect 1-2 similar ones with take_screenshot + get_node_data to extract their exact colors, spacing, radii, and fonts. Cross-reference with the design variables — if they differ, the design variables take priority.

**After receiving this tool's result:**
- Use take_screenshot on the created nodeId to verify it matches the intended design AND existing page style.
- Fix issues with apply_tailwind_classes (restyling) or update_node (precise property changes), then re-screenshot.
- If HTML parsing fails: simplify to basic <div> elements with standard Tailwind classes.

**FINAL REMINDER (read this last before generating HTML):**
Every color in your HTML MUST: (a) use a hex value from design variables via bg-[#HEX]/text-[#HEX]/border-[#HEX], AND (b) include the matching data-var-fill/data-var-text/data-var-stroke attribute. No exceptions. If you generated HTML without data-var-* on colored elements, STOP and redo it.`, {
        name: z
            .string()
            .min(1)
            .describe("Required root node name for this creation. Always provide a clear semantic name."),
        htmlTailwindCode: z
            .string()
            .describe("The HTML code with Tailwind CSS classes to convert into Figma nodes"),
        targetNodeId: z
            .string()
            .optional()
            .describe("The ID of the reference node for positioning. If omitted, appends to the current page at (0,0)."),
        position: z
            .enum(["top", "bottom", "left", "right", "inside"])
            .optional()
            .describe("Where to place the new nodes relative to the target node. 'inside' appends as a child."),
    }, async (params) => {
        try {
            // Step 1: Parse HTML/Tailwind into Figma node tree
            const tree = parseHtmlToFigmaTree(params.htmlTailwindCode);
            // Step 2: Send parsed tree to Figma plugin for rendering
            // 60s timeout — complex UIs with many nodes + font loading need time
            const result = await sendToFigma("create_from_json", {
                tree,
                name: params.name,
                targetNodeId: params.targetNodeId,
                position: params.position,
            }, 60_000);
            return textResult(result);
        }
        catch (error) {
            const errMsg = error instanceof Error ? error.message : String(error);
            // Provide actionable, context-specific error guidance
            if (errMsg.includes("No valid HTML")) {
                return textResult({
                    error: errMsg,
                    hint: "The provided HTML code is empty or contains no valid elements. Ensure you provide at least one <div> or text element.",
                });
            }
            if (errMsg.includes("timed out")) {
                return textResult({
                    error: "Figma plugin timed out while rendering nodes.",
                    hint: "The HTML may be too complex for a single call. Try: 1) Split into smaller sections using multiple ui_design calls. 2) Reduce nesting depth. 3) Use check_connection to verify the plugin is still connected.",
                });
            }
            if (errMsg.includes("not connected")) {
                return textResult({
                    error: errMsg,
                    hint: "The Figma plugin is not connected. Use check_connection to verify and reconnect.",
                });
            }
            return textResult({
                error: errMsg,
                hint: "HTML parsing or rendering failed. Simplify the layout: use <div> elements with basic Tailwind classes (bg, flex, p, w, h, text, rounded). Ensure all elements have a name attribute.",
            });
        }
    });
}
