import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerSaveDesignVariablesTool(server: McpServer) {
  server.tool(
    "save_design_variables",
    `Parse the FIGMA_AI_DESIGN_GUIDE frame on the current page, extract all design tokens (colors, fonts, spacing, radii, shadows), and save them as native Figma Variables in a prefixed "DesignSystem/{prefix}" collection.

**When to call:**
- Immediately after get_design_system returns found: true
- Before any ui_design or plan_ui_designing execution
- After implement_design_system creates a new design guide

**What it does:**
1. Finds the FIGMA_AI_DESIGN_GUIDE frame on the current page
2. Reads the stored prefix from the guide frame metadata
3. Walks its children to extract label → value pairs from each section (Colors, Typography, Spacing, Border Radius, Shadows)
4. Creates a Figma VariableCollection named "DesignSystem/{prefix}" with prefixed variable names (e.g. "myapp/primaryColor")
5. Creates typed variables: COLOR for hex values, FLOAT for numbers, STRING for Tailwind class names
6. Variables are scoped appropriately (e.g., color fills, corner radii, gap, font sizes)

**Prefix:** ALWAYS pass the prefix you received from the user or from implement_design_system. This is critical — without it, the collection and variables won't be created under the correct namespace. Example: prefix "myapp" → collection "DesignSystem/myapp", variables "myapp/primaryColor", "myapp/bgColor", etc. If omitted as a last resort, auto-detection from the FIGMA_AI_DESIGN_GUIDE frame is attempted, but explicit is always preferred.

**After calling:** Use get_design_variables to retrieve the saved tokens and use them in all subsequent ui_design calls. The returned tokens are the ONLY values permitted in UI generation.

**Collection suffix:** For theme variants (e.g. dark/light), pass collectionSuffix (e.g. "dark" → "DesignSystem/{prefix}/dark"). Omit for the default collection.`,
    {
      prefix: z
        .string()
        .optional()
        .describe(
          'ALWAYS pass the style prefix from the user (e.g. "myapp", "dashboard"). This determines the collection name "DesignSystem/{prefix}" and variable names "{prefix}/variableName". Without this, variables may not be created correctly.',
        ),
      collectionSuffix: z
        .string()
        .optional()
        .describe(
          'Optional suffix for theme variants. E.g. "dark" → "DesignSystem/{prefix}/dark". Omit for default collection.',
        ),
    },
    async (params) => {
      return await runFigmaCommand(
        "save_design_variables",
        {
          prefix: params.prefix || "",
          collectionSuffix: params.collectionSuffix || "",
        },
        30_000,
      );
    },
  );
}
