import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerImplementDesignSystemTool(server: McpServer) {
  server.tool(
    "implement_design_system",
    `Create a design system in Figma: builds a FIGMA_AI_DESIGN_GUIDE frame AND simultaneously creates native Figma Variables in a prefixed "DesignSystem/{prefix}" collection. The guide frame displays every variable name and its value, keeping them synced.

**YOU MUST provide structured \`tokens\`** — a JSON object of variableName → value pairs.
Do NOT rely on free-text parsing. Decide the exact token values BEFORE calling this tool.

**The tokens you provide here become the ONLY allowed values for ALL future UI generation on this page.** Choose them carefully — they define every color, font, spacing, radius, and shadow the design system permits. Every ui_design call MUST use exclusively these token values. No other colors, spacing, fonts, radii, or shadows are allowed.

**Variable prefix (REQUIRED — MUST BE PROVIDED BY THE USER):** A page/project-specific prefix that namespaces ALL variables. You MUST ask the user for this prefix before calling this tool. NEVER invent or guess a prefix.
• prefix "myapp" → collection "DesignSystem/myapp", variables named "myapp/primaryColor", "myapp/bgColor", etc.
• If variables with this prefix already exist in Figma, they become this page's theme — enabling cross-page theme sharing.
• The prefix is stored in the FIGMA_AI_DESIGN_GUIDE frame in a "var-__prefix__" metadata row, so it can be auto-detected by save_design_variables and get_design_variables later.

**Template sections** (the guide frame renders these in order):
• COLORS: primaryColor, secondaryColor, accentColor, bgColor, cardBgColor, surfaceColor, textColor, headingColor, mutedTextColor, borderColor, successColor, warningColor, errorColor
• TYPOGRAPHY: fontFamily, headingFontSize, bodyFontSize, smallFontSize, fontWeight
• SPACING: spacing, padding, gap, containerPadding
• BORDER RADII: borderRadius, cardRadius, buttonRadius
• SHADOWS: shadow, cardShadow
You can add any extra variable names — they will appear in an "OTHER" section.

**Variable suffix (optional):** For theme variants within the same prefix. Pass \`collectionSuffix\` to add a variant:
• prefix "myapp", no suffix → collection "DesignSystem/myapp"
• prefix "myapp", suffix "dark" → collection "DesignSystem/myapp/dark"
The guide frame title will show both prefix and suffix.

**What happens internally:**
1. Removes any existing FIGMA_AI_DESIGN_GUIDE frame (to allow re-creation)
2. Builds a new guide frame with prefix stored as metadata, variable names as labels, and values as text
3. Creates/updates a Figma VariableCollection with prefixed variable names (e.g. "myapp/primaryColor")
4. Returns frameId, collectionId, prefix, and the full variables map

**After receiving this tool's result:**
- Call take_screenshot on the returned frameId to verify the guide looks correct
- Variables are already created — call get_design_variables to retrieve the token map for use in ui_design
- To change values later, use update_design_variables (it syncs both variables AND the guide frame)
- ONLY the variables listed in the FIGMA_AI_DESIGN_GUIDE may be used in UI generation — no others`,
    {
      tokens: z
        .record(z.string(), z.string())
        .describe(
          'Structured design tokens. Keys are variable names, values are the token values. Example: { "primaryColor": "#3B82F6", "bgColor": "#111827", "fontFamily": "Inter", "borderRadius": "rounded-2xl", "spacing": "gap-4", "shadow": "shadow-lg" }',
        ),
      prefix: z
        .string()
        .min(1)
        .describe(
          'REQUIRED — MUST come from the user, never invented. Page/project-specific prefix for all variables. E.g. "myapp", "dashboard", "brandx". Variables will be named "{prefix}/{variableName}" and collection named "DesignSystem/{prefix}". ASK the user for this value before calling.',
        ),
      requirements: z
        .string()
        .optional()
        .describe(
          "Optional free-text description of the design requirements. Stored as reference in the guide frame under RAW REQUIREMENTS section.",
        ),
      collectionSuffix: z
        .string()
        .optional()
        .describe(
          'Optional suffix for theme variants within the prefix. E.g. "dark", "light", "mobile". Creates collection named "DesignSystem/{prefix}/{suffix}". Omit for the default collection.',
        ),
    },
    async (params) => runFigmaCommand("implement_design_system", params),
  );
}
