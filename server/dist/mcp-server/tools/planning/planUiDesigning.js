import { textResult } from "../helpers.js";
export function registerPlanUiDesigningTool(server) {
    server.tool("plan_ui_designing", `Generate a structured step-by-step UI design plan for building complete interfaces in Figma. Returns a planning template that MUST be followed for all multi-screen UI generation.

**After receiving this tool's result:**
1. Fill in the template with specific screen names, dimensions, and component details based on the user's requirements.
2. Present the completed plan to the user and ask for explicit approval before proceeding.
3. If approved: Execute Phase 0 FIRST (design consistency check — analyze existing pages). Then Phase 1 (empty frames). Then Phase 2 (design system). Then Phase 3 (components).
4. If the user wants changes: Modify the plan and re-present for approval.
5. NEVER skip Phase 0 when the page already has existing frames — design consistency depends on it.`, {}, async () => {
        const planTemplate = {
            title: "UI Design Execution Plan",
            description: "This is the mandatory planning template for multi-screen UI generation. Fill in all sections based on user requirements before execution.",
            critical_constraint: "HARD REQUIREMENT: A FIGMA_AI_DESIGN_GUIDE frame MUST exist on the current page before ANY UI is created. Call get_design_system first — if not found, STOP and ask the user TWO things: (1) whether to copy an existing guide or generate a new one, and (2) what STYLE PREFIX to use (e.g. project name 'myapp', brand name 'acme'). The prefix is REQUIRED — do NOT invent one yourself. Then call save_design_variables to persist tokens, then get_design_variables to retrieve them. Use ONLY those variable values in Tailwind classes. NEVER invent colors, fonts, radii, or spacing. All variables are stored as '{prefix}/{variableName}' in the 'DesignSystem/{prefix}' collection.",
            phases: [
                {
                    phase: 0,
                    name: "Design Consistency Check",
                    description: "MANDATORY before creating any new page/screen when other frames already exist on the page. Analyze existing pages to extract the established design language so the new page matches perfectly.",
                    skip_when: "The Figma page is completely empty (no existing frames at all).",
                    instructions: [
                        "Step 1 — Inventory: Call get_node_list({ level: 1 }) to see all top-level frames currently on the page.",
                        "Step 2 — Select references: Identify 1-2 existing frames most visually similar to the new page you are about to build (e.g., if adding a Settings screen, reference Profile or Dashboard).",
                        "Step 3 — Screenshot references: Call take_screenshot on each selected frame. Study the screenshots to understand: background color, card styles, typography, button shapes, spacing, color palette.",
                        "Step 4 — Extract properties: Call get_node_data on each reference frame to get exact values: fills (hex), cornerRadius, padding, fontFamily, fontSize, fontWeight, itemSpacing, effects (shadows, blurs).",
                        "Step 5 — Design system: Call get_design_system to get any formal design tokens.",
                        "Step 6 — Synthesize: Write a short internal style summary before proceeding (e.g., 'Dark bg-gray-900, cards bg-gray-800 rounded-2xl, primary blue-600, Inter 14px body, 20px bold headings, 16px gap'). This becomes the strict constraint for ALL new UI in Phase 3.",
                    ],
                    template: {
                        referenceFrames: [
                            {
                                frameId: "<id from get_node_list>",
                                frameName: "<name>",
                                extractedStyle: {
                                    backgroundColor: "<e.g. bg-gray-900>",
                                    cardBackground: "<e.g. bg-gray-800>",
                                    primaryColor: "<e.g. blue-600>",
                                    borderRadius: "<e.g. rounded-2xl>",
                                    fontFamily: "<e.g. Inter>",
                                    bodyFontSize: "<e.g. text-sm>",
                                    headingFontSize: "<e.g. text-xl font-bold>",
                                    spacing: "<e.g. gap-4 p-6>",
                                    shadows: "<e.g. shadow-lg>",
                                    otherPatterns: "<any other observed patterns>",
                                },
                            },
                        ],
                    },
                },
                {
                    phase: 1,
                    name: "Create Empty Screen Frames",
                    description: "Create all screen frames with proper names, dimensions, and background colors. No content yet — just empty containers. Background color MUST match findings from Phase 0.",
                    instructions: [
                        "Determine all screens needed (e.g., Home, Profile, Settings, Login).",
                        "For each screen, decide: name, width (typically 375 for mobile, 1440 for desktop), height, and backgroundColor — use the EXACT color extracted in Phase 0.",
                        "Use ui_design to create each screen container, and ALWAYS pass a name parameter.",
                        "Position frames side by side with 100px gaps for easy navigation.",
                        "Record all created frame IDs for Phase 3.",
                    ],
                    template: {
                        screens: [
                            {
                                name: "<screen_name>",
                                width: "<number>",
                                height: "<number>",
                                backgroundColor: "{ r, g, b } — from Phase 0 analysis",
                                position: "{ x, y }",
                            },
                        ],
                    },
                },
                {
                    phase: 2,
                    name: "Design System — MANDATORY GATE",
                    description: "A FIGMA_AI_DESIGN_GUIDE MUST exist before ANY UI is created. This is a hard gate — do NOT proceed to Phase 3 without a confirmed design system. Store all tokens in variables with proper prefix.",
                    instructions: [
                        "Call get_design_system to check if a FIGMA_AI_DESIGN_GUIDE frame exists on the current page.",
                        'If NOT found: STOP. Ask the user TWO questions: (A) \'No design system found. Would you like to (1) copy an existing FIGMA_AI_DESIGN_GUIDE from another page, or (2) let me generate a new one?\' AND (B) \'What style prefix should I use for the design system? This is usually your project name, brand name, or app name (e.g. "myapp", "dashboard", "acme"). The prefix groups all design variables together.\' — Do NOT continue until BOTH are answered. NEVER invent a prefix yourself.',
                        "If found: Read the prefix from the guide (it is stored in a var-__prefix__ metadata row). Proceed with that existing prefix.",
                        "IMPORTANT — PREFIX IS MANDATORY: Every design system MUST have a user-provided prefix. The prefix is used for: (1) the variable collection name → 'DesignSystem/{prefix}', (2) every variable name → '{prefix}/primaryColor', '{prefix}/bgColor', etc. This enables cross-page theme sharing. You MUST ask the user for the prefix — do NOT make one up.",
                        "When calling implement_design_system, pass the user's chosen prefix in the 'prefix' parameter. The tool will store it in the guide frame and use it to prefix all variable names.",
                        "Call save_design_variables(collectionSuffix?) to persist all tokens from the guide into Figma native Variables. Variables will be created as '{prefix}/{variableName}' in the 'DesignSystem/{prefix}' collection.",
                        "Then call get_design_variables(collectionSuffix?) to retrieve the saved token map. This returns both bare token names (e.g. primaryColor) and prefixed names (e.g. myapp/primaryColor). Use the BARE names for Tailwind and the EXACT values in your HTML.",
                        "LIST ALL variable tokens WITH their values — the model must have an explicit reference table of every token for Phase 3. Example: primaryColor=#3B82F6, borderRadius=rounded-2xl, bodyFont=Inter, headingFontSize=text-xl, cardBackground=#1F2937, etc.",
                        "Verify the returned tokens cover colors, fonts, spacing, radii, and shadows. If any are missing, note them and ask the user before Phase 3.",
                        "ALL subsequent ui_design calls in Phase 3 MUST use ONLY the values from get_design_variables. Never invent or guess values.",
                        "For multi-variant files: the user may ask for 'dark' and 'light' variants. Call implement_design_system with different collectionSuffix for each. The guide title will show the suffix (e.g. 'FIGMA AI DESIGN GUIDE — dark') and variables are stored in 'DesignSystem/{prefix}/{suffix}'.",
                    ],
                    template: {
                        prefix: "<ASK THE USER — e.g. 'myapp', 'dashboard', 'acme'. NEVER invent this yourself.>",
                        collectionName: "DesignSystem/{prefix}",
                        variableNaming: "{prefix}/{variableName}",
                        collectionSuffix: "<optional — 'dark', 'light', 'mobile', etc.>",
                        tokenList: "<List ALL tokens: primaryColor=#hex, bgColor=#hex, fontFamily=Inter, borderRadius=rounded-2xl, spacing=gap-4, shadow=shadow-lg, etc.>",
                    },
                },
                {
                    phase: 3,
                    name: "Fill Frames with Components — STRICT INCREMENTAL BUILD",
                    description: "For each screen frame, build the component tree incrementally — one section at a time. NEVER generate a full page in a single ui_design call. Every Tailwind class MUST use values from the design variables.",
                    critical_rule: "NEVER generate an entire page in one ui_design call. Always create the parent frame first, then add sections one-by-one with position: 'inside' and targetNodeId pointing to the parent frame. All sections MUST be children of the parent — never create them as separate floating top-level frames. ABSOLUTE VARIABLE RULE: Cross-check EVERY color hex, font name, font size, border-radius, spacing, and shadow in your HTML against the variable token list from Phase 2. If a value does not come from the token list, DO NOT use it — substitute the closest matching variable token. No invented values allowed.",
                    instructions: [
                        "Work on ONE screen at a time.",
                        "Step 1 — Create parent frame: Use ui_design to create ONLY the outer page/screen frame (empty or with a minimal wrapper like background color + auto-layout direction). Record the returned nodeId — this is the 'parentFrameId'.",
                        "Step 2 — Plan sections: List all major sections for this screen (header, hero, content areas, sidebar, footer, etc.).",
                        "Step 3 — Build each section incrementally: For EACH section, make a SEPARATE ui_design call with: targetNodeId = parentFrameId, position = 'inside'. This appends the section as a child of the parent frame.",
                        "Step 4 — Verify after each section: Call take_screenshot on the parentFrameId after adding each section. Compare to Phase 0 reference screenshots for consistency.",
                        "Step 5 — Fix issues immediately: If a section doesn't match, use apply_tailwind_classes, update_node, or replace_node_with_html to fix it BEFORE moving to the next section.",
                        "Every HTML element MUST include a name attribute (e.g. <div name='Sidebar'>) — this becomes the Figma layer name.",
                        "Use data-type attribute for native Figma primitives: data-type='rect' for rectangles, 'ellipse' for circles/ovals, 'star' for stars, 'line' for dividers, 'polygon' for shapes, 'vector' with data-path for custom paths.",
                        "CONSISTENCY RULE: Use the SAME background colors, border radii, font sizes, spacing values, and shadow styles as the reference frames from Phase 0 and the design variables from Phase 2. NEVER invent new values.",
                        "VARIABLE TOKEN RULE: For every HTML element, ensure: (1) background/text/border colors use EXACT hex values from design variables (e.g. bg-[#3B82F6] if primaryColor=#3B82F6), (2) border-radius uses the EXACT class from design variables (e.g. rounded-2xl if borderRadius=rounded-2xl), (3) spacing/gap/padding use values from design variables (e.g. gap-4 if cardSpacing=gap-4), (4) font family/size/weight match design variable values. If in doubt, re-check get_design_variables output.",
                        "For complex sections: break them further into sub-components (e.g., a dashboard section → stats row + chart area + table). Each sub-component can be a separate ui_design call with position: 'inside' targeting either the parent or the section frame.",
                    ],
                    template: {
                        screenComponents: [
                            {
                                parentFrameId: "<frame_id_from_phase_1>",
                                sections: [
                                    {
                                        order: 1,
                                        name: "<section_name>",
                                        description: "<what_it_contains>",
                                        htmlTailwind: "<html_code — ONE section only, not the full page>",
                                        targetNodeId: "<parentFrameId>",
                                        position: "inside",
                                    },
                                ],
                            },
                        ],
                    },
                },
                {
                    phase: 4,
                    name: "Review & Consistency Check",
                    description: "Visual review of all new screens, comparing them against the Phase 0 reference screenshots to confirm design consistency.",
                    instructions: [
                        "Use take_screenshot on each new screen frame.",
                        "Compare each screenshot visually against the reference frames from Phase 0: same background, card style, button shapes, font sizes, spacing, color palette, border radii.",
                        "If visual inconsistencies exist with other pages: use apply_tailwind_classes, update_node, or batch_update_nodes to align them, then screenshot again.",
                        "Use get_node_data to spot-check individual component properties if the screenshot reveals ambiguous styling differences.",
                        "Repeat the screenshot → compare → fix cycle until the new page is visually consistent with the existing design system.",
                        "Present the final result to the user for feedback.",
                    ],
                },
            ],
            supported_elements: {
                tags: [
                    "div",
                    "span",
                    "p",
                    "h1-h6",
                    "button",
                    "section",
                    "header",
                    "footer",
                    "nav",
                    "ul",
                    "li",
                    "hr (auto-maps to Line)",
                    "svg (auto-maps to Vector)",
                ],
                data_type_primitives: {
                    description: "Add data-type attribute to any element to create a native Figma shape instead of a frame.",
                    types: [
                        'data-type="rect" → Rectangle',
                        'data-type="ellipse" / "circle" → Ellipse',
                        'data-type="line" → Line',
                        'data-type="star" → Star (data-points, data-inner-radius)',
                        'data-type="polygon" → Polygon (data-points)',
                        'data-type="vector" → Vector (data-path for SVG path)',
                        'data-type="component" → Component (like frame, reusable)',
                        'data-type="instance" → Instance (data-component-key)',
                    ],
                    example: '<div name="Avatar" data-type="ellipse" class="bg-blue-500 w-12 h-12"></div>',
                },
                tailwind_classes: [
                    "bg-{color}-{shade}, bg-white, bg-black, bg-transparent",
                    "text-{color}-{shade}, text-white, text-black",
                    "border-{color}-{shade}",
                    "w-{n}, w-full, w-screen, w-auto, w-px",
                    "h-{n}, h-full, h-screen, h-auto, h-px",
                    "min-w-{n}, max-w-{n}, min-h-{n}, max-h-{n}",
                    "flex, flex-col, flex-row, flex-wrap, flex-nowrap, flex-1, flex-auto, flex-none",
                    "grid, grid-cols-{n}, inline-flex, inline-block, block, hidden",
                    "p-{n}, px-{n}, py-{n}, pt/pr/pb/pl-{n}",
                    "m-{n}, mx-{n}, my-{n}, mt/mr/mb/ml-{n}",
                    "gap-{n}, gap-x-{n}, gap-y-{n}, space-x-{n}, space-y-{n}",
                    "items-center/start/end/stretch/baseline",
                    "justify-center/start/end/between/around/evenly",
                    "self-center/start/end/stretch",
                    "rounded, rounded-{size}, rounded-full, rounded-none, rounded-t/r/b/l-{size}",
                    "border, border-{n}, border-dashed, border-dotted",
                    "text-xs/sm/base/lg/xl/2xl/3xl/4xl/5xl",
                    "font-thin/light/normal/medium/semibold/bold/extrabold/black",
                    "italic, underline, line-through, no-underline",
                    "uppercase, lowercase, capitalize, normal-case",
                    "text-left/center/right/justify",
                    "leading-{n}, tracking-{n}, line-clamp-{n}, truncate",
                    "opacity-{n}",
                    "shadow-sm/md/lg/xl/2xl/none",
                    "blur-sm/md/lg/xl/2xl/3xl, backdrop-blur-{size}",
                    "bg-gradient-to-{t/r/b/l/tr/tl/br/bl}, from-{color}-{shade}, via-{color}-{shade}, to-{color}-{shade}",
                    "relative, absolute, inset-{n}, top/right/bottom/left-{n}, z-{n}",
                    "overflow-hidden/visible/scroll/auto",
                ],
                limitations: [
                    "No <img> rendering (use colored placeholder divs or data-type='ellipse' for avatars).",
                    "NEVER use emojis as icons (🏠📦👥 etc.) — they render as text in Figma, not vector icons. Use inline <svg> elements with proper SVG path markup, or small colored rect/circle placeholders (e.g. data-type='rect' class='bg-gray-400 w-5 h-5 rounded') when exact SVG paths are unavailable.",
                    "No animations or transitions.",
                    "No CSS custom properties or inline styles.",
                    "Grid is simulated with nested auto-layout.",
                    "Use take_screenshot after each phase to visually verify the output.",
                ],
            },
            available_tools: {
                description: "Complete toolkit available during execution. Choose the right tool for each task.",
                discovery: {
                    check_connection: "ALWAYS call first — verifies Figma plugin is connected.",
                    get_node_list: "Flat list of nodes with name/id/type. Use level=1 for top-level frames, level=-1 for all. Supports type filtering. Best for inventory and scanning.",
                    get_page_nodes: "Nested tree structure. Use when you need to understand parent-child relationships.",
                    get_node_data: "Full properties of a single node (fills, effects, layout, text). Use to extract exact style values.",
                    get_selection: "Get the currently selected node(s) in Figma.",
                    search_components_by_name: "Find nodes by partial name match across the document.",
                    take_screenshot: "Visual capture of any node. Use after EVERY creation or modification to verify the result.",
                },
                design_system: {
                    get_design_system: "Retrieve the FIGMA_AI_DESIGN_GUIDE frame and its design tokens.",
                    implement_design_system: "Create a new FIGMA_AI_DESIGN_GUIDE frame from structured tokens. Accepts tokens (key-value map), optional requirements (free text), and optional collectionSuffix for variants (dark/light/mobile/web). Simultaneously creates Figma Variables in the DesignSystem collection.",
                    save_design_variables: "Parse FIGMA_AI_DESIGN_GUIDE and save all tokens as native Figma Variables. Supports collectionSuffix for targeting specific collections (e.g. 'dark' → 'DesignSystem/dark').",
                    get_design_variables: "Retrieve the saved token map from a DesignSystem variable collection. Supports collectionSuffix. Call before every ui_design.",
                    update_design_variables: "Update or create individual design variables and automatically sync changes back to the FIGMA_AI_DESIGN_GUIDE frame (updates text values and color swatches in-place). Supports collectionSuffix. Use for theme switching, color changes, or any design token adjustment.",
                },
                creation: {
                    ui_design: "Convert HTML/Tailwind code into Figma nodes. Primary creation tool. Every element needs a name attribute.",
                },
                modification: {
                    apply_tailwind_classes: "Restyle a node using Tailwind classes — easiest way to change colors, spacing, borders, shadows.",
                    update_node: "Set raw Figma properties (x, y, fills, text, fontSize). Use for precise single-node changes.",
                    batch_update_nodes: "Update 2+ nodes in one call (same properties as update_node).",
                    replace_node_with_html: "Rebuild a node from new HTML/Tailwind — use when the structure (children, nesting) needs to change.",
                    clone_node: "Duplicate a node with optional repositioning or reparenting.",
                    delete_node: "Permanently remove a node. Irreversible.",
                    reorder_node: "Change z-order (front/back) or reparent a node into a different frame.",
                },
            },
        };
        return textResult(planTemplate);
    });
}
