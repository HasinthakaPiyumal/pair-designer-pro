import { z } from "zod";
import { sendToFigma } from "../../../plugin-server/index.js";
import { textResult } from "../helpers.js";
import { runFigmaCommand } from "../helpers.js";
export function registerGetDesignSystemTool(server) {
    server.tool("get_design_system", `Locate and retrieve the project's design guide from the Figma document. Searches for a frame named "FIGMA_AI_DESIGN_GUIDE" on the current page and returns its contents including the variable prefix.

**This tool is a MANDATORY prerequisite before calling ui_design or plan_ui_designing.**
You MUST call this tool first and confirm a design system exists before generating any UI.

**Variable prefix:** The design guide stores a prefix (e.g. "myapp") that namespaces all variables. When found, use this prefix with all subsequent design variable operations. The prefix enables cross-page theme sharing — if another page uses the same prefix, they share variables. Variables are named "{prefix}/{variableName}" (e.g. "myapp/primaryColor") in the "DesignSystem/{prefix}" collection.

**IMPORTANT — Existing collection reuse:**
If the user provides a prefix and a "DesignSystem/{prefix}" collection ALREADY exists in the Figma file (even without a FIGMA_AI_DESIGN_GUIDE frame on this page), this tool returns collectionExists: true. In that case:
- Do NOT create a new design guide or call implement_design_system.
- Do NOT call save_design_variables.
- Go DIRECTLY to get_design_variables with that prefix to retrieve the tokens, then proceed to ui_design.
This enables reusing design variables across pages without recreating the design system.

**After receiving this tool's result:**
- If found: true (guide frame exists): Find the prefix from the "var-__prefix__" row. Call save_design_variables to persist tokens, then get_design_variables to retrieve the token map.
- If collectionExists: true (collection found but no guide frame): SKIP save_design_variables. Go directly to get_design_variables with the prefix.
- If found: false AND collectionExists: false: **STOP.** Ask the user: (a) whether to copy or generate a design guide, and (b) what style prefix to use. NEVER invent a prefix.

**Collection suffix / multi-variant:** The design file may have multiple variable collections for different themes within the same prefix (e.g. "DesignSystem/myapp/dark", "DesignSystem/myapp/light"). After retrieving the guide, use the appropriate collectionSuffix when calling save_design_variables and get_design_variables. If the user mentions a variant, always pass the suffix.`, {
        prefix: z
            .string()
            .optional()
            .describe('Optional style prefix from the user (e.g. "myapp", "dashboard"). When provided, the tool checks if a "DesignSystem/{prefix}" collection already exists — if so, you can skip design guide creation and go directly to get_design_variables.'),
    }, async (params) => {
        try {
            // Step 1: Search for the design guide frame on the current page
            const searchResult = (await sendToFigma("search_components_by_name", {
                name: "FIGMA_AI_DESIGN_GUIDE",
            }));
            if (Array.isArray(searchResult) && searchResult.length > 0) {
                // Guide frame found — return its data
                const guideNodeId = searchResult[0].nodeId;
                const nodeData = await sendToFigma("get_node_data", {
                    nodeId: guideNodeId,
                });
                return textResult({
                    found: true,
                    collectionExists: true,
                    nodeId: guideNodeId,
                    designSystem: nodeData,
                    message: 'Design system retrieved successfully. Look for the "var-__prefix__" row in the guide frame to find the active prefix (it will be a frame with two text children: "prefix:" and the actual prefix value). Note this prefix — all variables are stored as "{prefix}/variableName" in the "DesignSystem/{prefix}" collection. Now call save_design_variables to persist all tokens into Figma native Variables (with prefix), then call get_design_variables to retrieve the token map. Use ONLY those token values in all subsequent ui_design calls.',
                });
            }
            // Step 2: No guide frame found. If prefix provided, check for existing collection.
            const prefix = params.prefix || "";
            if (prefix) {
                const varResult = (await runFigmaCommand("get_design_variables", { prefix, collectionSuffix: "" }, 15_000));
                // Parse the response to check if collection was found
                let collectionFound = false;
                let collectionData = {};
                try {
                    if (varResult?.content?.[0]?.text) {
                        collectionData = JSON.parse(varResult.content[0].text);
                        collectionFound = collectionData.found === true;
                    }
                }
                catch {
                    // Parse failed — treat as not found
                }
                if (collectionFound) {
                    return textResult({
                        found: false,
                        collectionExists: true,
                        prefix,
                        collectionName: collectionData.collectionName,
                        tokens: collectionData.tokens,
                        prefixedTokens: collectionData.prefixedTokens,
                        message: `No FIGMA_AI_DESIGN_GUIDE frame on this page, but a "DesignSystem/${prefix}" collection already exists with ${Object.keys(collectionData.tokens || {}).length} variables. SKIP design guide creation — go DIRECTLY to get_design_variables with prefix "${prefix}" and use those tokens for all ui_design calls. Do NOT call implement_design_system or save_design_variables.`,
                    });
                }
            }
            // Step 3: Neither guide frame nor collection found — ask the user
            return textResult({
                found: false,
                collectionExists: false,
                message: "STOP: No FIGMA_AI_DESIGN_GUIDE found on this page and no existing DesignSystem collection found." +
                    (prefix
                        ? ` (checked for "DesignSystem/${prefix}" — not found)`
                        : " No prefix was provided to check for an existing collection.") +
                    "\n\nASK THE USER these two questions NOW:\n1. \"No design system found on this page. Would you like to (a) copy an existing FIGMA_AI_DESIGN_GUIDE frame from another page, or (b) let me generate a new one?\"\n2. \"What style prefix should I use for the design variables? This is usually your project name, brand name, or app name (e.g. 'myapp', 'dashboard', 'acme'). The prefix groups and names all variables like {prefix}/primaryColor.\"\n\nDo NOT proceed until the user answers BOTH questions. Do NOT invent a prefix yourself — it MUST come from the user.",
            });
        }
        catch (error) {
            const errMsg = error instanceof Error ? error.message : String(error);
            return textResult({
                found: false,
                collectionExists: false,
                error: errMsg,
                message: `Failed to retrieve design system: ${errMsg}`,
            });
        }
    });
}
