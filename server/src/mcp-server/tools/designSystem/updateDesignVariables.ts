import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendToFigma } from "../../../plugin-server/index.js";
import { textResult } from "../helpers.js";

export function registerUpdateDesignVariablesTool(server: McpServer) {
  server.tool(
    "update_design_variables",
    `Update existing design token variables in the prefixed "DesignSystem/{prefix}" Figma Variable collection. Use this tool to change themes, tweak colors, adjust spacing, or apply any design setting change requested by the user.

**STRICT RULE: You may ONLY update variables that already exist in the FIGMA_AI_DESIGN_GUIDE / DesignSystem collection.** NEVER create new variable names. If you need a variable that doesn't exist, ask the user to update the design guide first via implement_design_system. Call get_design_variables first to see which variable names are available.

**When to call:**
- User asks to change a theme (e.g. "make it dark", "switch to light mode", "use a warm palette")
- User asks to change specific design tokens (e.g. "change primary color to green", "increase border radius", "use Inter font")
- User wants to tweak the overall look without rebuilding the design guide
- After any design system adjustment that should be reflected in future UI generation

**How it works:**
1. Call get_design_variables FIRST to see which variables exist and their current values
2. Pass a JSON object of variable name → new value pairs (use BARE names without prefix, e.g. "primaryColor" not "myapp/primaryColor")
3. ONLY existing variables are updated — unknown variable names are REJECTED and returned in a "rejected" list
4. Colors should be hex strings (e.g. "#3B82F6"), numbers as strings (e.g. "16"), Tailwind classes as strings (e.g. "rounded-2xl")
5. Returns: the updated variables, rejected variables, AND the full current token map (allTokens)

**Allowed variable names from FIGMA_AI_DESIGN_GUIDE:**
- Colors: primaryColor, secondaryColor, accentColor, bgColor, cardBgColor, textColor, mutedTextColor, headingColor, borderColor, successColor, warningColor, errorColor
- Typography: fontFamily, headingFontSize, bodyFontSize, smallFontSize, fontWeight
- Layout: borderRadius, cardRadius, buttonRadius, spacing, padding, gap, containerPadding
- Effects: shadow, cardShadow
(Plus any extra variables defined in the design guide's OTHER section)

**Theme switching example:**
To switch from light to dark theme, update multiple variables at once:
\`\`\`json
{
  "bgColor": "#111827",
  "cardBgColor": "#1F2937",
  "textColor": "#F9FAFB",
  "mutedTextColor": "#9CA3AF",
  "borderColor": "#374151"
}
\`\`\`

**After calling:** The returned allTokens contains the complete current state of all design variables. Use these values in all subsequent ui_design calls. If UI already exists on the page, use apply_tailwind_classes or batch_update_nodes to update existing nodes to match the new tokens.

**Guide sync:** When variables are updated, the FIGMA_AI_DESIGN_GUIDE frame is automatically synced — value text and color swatches are updated in-place to match the new variable values.

**Collection suffix:** For theme variants, pass collectionSuffix (e.g. "dark" → "DesignSystem/{prefix}/dark"). Omit for the default collection.`,
    {
      variables: z
        .record(z.string(), z.string())
        .describe(
          'A JSON object of variable name → new value pairs. Use BARE names without prefix (e.g. "primaryColor" not "myapp/primaryColor"). Only existing variables from FIGMA_AI_DESIGN_GUIDE are allowed — unknown names will be rejected. Example: { "primaryColor": "#22C55E", "borderRadius": "rounded-xl", "fontFamily": "Inter" }',
        ),
      prefix: z
        .string()
        .optional()
        .describe(
          'ALWAYS pass the style prefix from the user (e.g. "myapp", "dashboard"). This determines which collection to update: "DesignSystem/{prefix}". Without this, the tool may look up the wrong collection.',
        ),
      collectionSuffix: z
        .string()
        .optional()
        .describe(
          'Optional suffix for theme variants. E.g. "dark" → "DesignSystem/{prefix}/dark". Omit for default collection.',
        ),
    },
    async (params) => {
      try {
        const result = await sendToFigma(
          "update_design_variables",
          {
            variables: params.variables,
            prefix: params.prefix || "",
            collectionSuffix: params.collectionSuffix || "",
          },
          30_000,
        );
        return textResult(result);
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        return textResult({
          error: errMsg,
          hint: "Failed to update design variables. Ensure save_design_variables has been called at least once to create the DesignSystem collection, or pass all needed variables in this call.",
        });
      }
    },
  );
}
