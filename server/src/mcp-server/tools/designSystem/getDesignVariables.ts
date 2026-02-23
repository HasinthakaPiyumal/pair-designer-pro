import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";

export function registerGetDesignVariablesTool(server: McpServer) {
  server.tool(
    "get_design_variables",
    `Retrieve all design tokens from the prefixed "DesignSystem/{prefix}" Figma Variable collection. Returns a map of token names to their values, plus the active prefix.

**When to call:**
- Before EVERY ui_design call — to ensure you are using the latest variable values
- After save_design_variables — to confirm tokens were stored correctly

**Returns:**
- found: true/false — whether the DesignSystem collection exists
- prefix: the active variable prefix (e.g. "myapp")
- tokens: { primaryColor: "#3B82F6", bgColor: "#111827", borderRadius: "rounded-2xl", ... }
- prefixedTokens: { "myapp/primaryColor": "#3B82F6", ... } — full prefixed variable names

**Variable prefix:** ALWAYS pass the prefix you received from the user or from implement_design_system. This ensures the correct collection is found. Without it, the tool may look up the wrong collection. Variables are stored as "{prefix}/{variableName}" but the tokens map returns them with bare names for easy use in Tailwind classes.

**STRICT USAGE RULE:** Every value in the returned tokens map MUST be used as-is in Tailwind classes. Never invent colors, radii, fonts, or spacing — ONLY use what this tool returns. These are the ONLY allowed design values for the FIGMA_AI_DESIGN_GUIDE on this page.

**Cross-page sharing:** If the same prefix is used on another page, both pages share the same variable set — enabling consistent theming across the file.

**Collection suffix:** For theme variants, pass collectionSuffix (e.g. "dark" → "DesignSystem/{prefix}/dark"). Omit for the default collection.`,
    {
      prefix: z
        .string()
        .optional()
        .describe(
          'ALWAYS pass the style prefix from the user (e.g. "myapp", "dashboard"). This determines which collection to look up: "DesignSystem/{prefix}". Without this, the wrong collection may be returned.',
        ),
      collectionSuffix: z
        .string()
        .optional()
        .describe(
          'Optional suffix for theme variants. E.g. "dark" → "DesignSystem/{prefix}/dark". Omit for the default collection.',
        ),
    },
    async (params) => {
      return await runFigmaCommand(
        "get_design_variables",
        {
          prefix: params.prefix || "",
          collectionSuffix: params.collectionSuffix || "",
        },
        15_000,
      );
    },
  );
}
