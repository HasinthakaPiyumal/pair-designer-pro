/// <reference types="@figma/plugin-typings" />

// ─── save_design_variables ─────────────────────────────────────────

/**
 * Parse the FIGMA_AI_DESIGN_GUIDE frame, extract design tokens,
 * and save them as Figma native Variables with prefix.
 * Supports optional collectionSuffix for multi-variant files.
 */
export async function saveDesignVariables(
  params: Record<string, unknown>,
): Promise<unknown> {
  try {
    const collectionSuffix = (params.collectionSuffix as string) || "";
    const explicitPrefix = (params.prefix as string) || "";

    // Step 1: Find the FIGMA_AI_DESIGN_GUIDE frame on the current page
    const guideFrame = findDesignGuideFrame();
    if (!guideFrame) {
      return {
        error:
          "No FIGMA_AI_DESIGN_GUIDE frame found on the current page. Create one first with implement_design_system.",
      };
    }

    // Step 2: Extract tokens and prefix from the guide frame's structure
    const { tokens, prefix: guidePrefix } =
      extractTokensAndPrefixFromGuide(guideFrame);
    if (Object.keys(tokens).length === 0) {
      return {
        error:
          "FIGMA_AI_DESIGN_GUIDE frame found but no design tokens could be extracted.",
      };
    }

    // Use explicit prefix if provided, otherwise fall back to guide-detected prefix
    const prefix = explicitPrefix || guidePrefix;
    if (!prefix) {
      return {
        error:
          "No prefix available. Pass a 'prefix' parameter or re-create the design guide with implement_design_system and provide a prefix.",
      };
    }

    // Step 3: Build collection name with prefix
    const collectionName = collectionSuffix
      ? `DesignSystem/${prefix}/${collectionSuffix}`
      : `DesignSystem/${prefix}`;

    // Step 4: Create or update Figma Variable Collection
    let collection = await findExistingCollection(collectionName);
    const isNew = !collection;

    if (!collection) {
      collection = figma.variables.createVariableCollection(collectionName);
    }

    const modeId = collection.defaultModeId;
    const existingVars = await getCollectionVariables(collection);

    // Step 5: Create/update variables for each token (with prefix)
    const savedVariables: Record<
      string,
      { id: string; name: string; type: string; value: unknown }
    > = {};

    const tokenKeys = Object.keys(tokens);
    for (let i = 0; i < tokenKeys.length; i++) {
      const key = tokenKeys[i];
      const value = tokens[key];
      const { resolvedType, figmaValue } = classifyToken(key, value);

      // Prefix variable names: "myapp/primaryColor"
      const prefixedKey = `${prefix}/${key}`;

      let variable = existingVars.get(prefixedKey);
      if (!variable) {
        variable = figma.variables.createVariable(
          prefixedKey,
          collection,
          resolvedType,
        );
        variable.scopes = getScopesForToken(key, resolvedType);
      }

      variable.setValueForMode(modeId, figmaValue);

      savedVariables[key] = {
        id: variable.id,
        name: variable.name,
        type: resolvedType,
        value: value,
      };
    }

    return {
      success: true,
      prefix,
      collectionId: collection.id,
      collectionName: collection.name,
      isNewCollection: isNew,
      variableCount: Object.keys(savedVariables).length,
      tokens,
      variables: savedVariables,
      message: `Design tokens saved with prefix "${prefix}" to Figma Variables collection "${collectionName}". ${Object.keys(savedVariables).length} variables created/updated.`,
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    return { error: `Failed to save design variables: ${errMsg}` };
  }
}

// ─── get_design_variables ──────────────────────────────────────────

/**
 * Retrieve design tokens from a prefixed Figma variable collection.
 * Auto-detects prefix from the FIGMA_AI_DESIGN_GUIDE frame.
 * Returns both bare token names and prefixed token names.
 */
export async function getDesignVariables(
  params: Record<string, unknown>,
): Promise<unknown> {
  try {
    const collectionSuffix = (params.collectionSuffix as string) || "";
    const explicitPrefix = (params.prefix as string) || "";

    // Use explicit prefix if provided, otherwise auto-detect from guide frame
    const guideFrame = findDesignGuideFrame();
    const guidePrefix = guideFrame ? extractPrefixFromGuide(guideFrame) : "";
    const prefix = explicitPrefix || guidePrefix;

    // Build collection name with prefix
    let collectionName: string;
    if (prefix) {
      collectionName = collectionSuffix
        ? `DesignSystem/${prefix}/${collectionSuffix}`
        : `DesignSystem/${prefix}`;
    } else {
      // Fallback for legacy guides without prefix
      collectionName = collectionSuffix
        ? `DesignSystem/${collectionSuffix}`
        : "DesignSystem";
    }

    const collection = await findExistingCollection(collectionName);

    if (!collection) {
      return {
        found: false,
        prefix: prefix || null,
        tokens: {},
        prefixedTokens: {},
        message: `No "${collectionName}" variable collection found. Call save_design_variables first.`,
      };
    }

    const modeId = collection.defaultModeId;
    const variables = await getCollectionVariables(collection);
    const tokens: Record<string, string> = {};
    const prefixedTokens: Record<string, string> = {};

    for (const [name, variable] of variables) {
      const val = variable.valuesByMode[modeId];
      let strVal: string;
      if (typeof val === "string") {
        strVal = val;
      } else if (typeof val === "number") {
        strVal = String(val);
      } else if (typeof val === "object" && val !== null && "r" in val) {
        strVal = rgbToHex(val as { r: number; g: number; b: number });
      } else {
        continue;
      }

      // Store with prefixed name
      prefixedTokens[name] = strVal;

      // Strip prefix for bare token name
      const bareName =
        prefix && name.startsWith(`${prefix}/`)
          ? name.substring(prefix.length + 1)
          : name;
      tokens[bareName] = strVal;
    }

    return {
      found: true,
      prefix: prefix || null,
      collectionId: collection.id,
      collectionName: collection.name,
      tokens,
      prefixedTokens,
      message:
        "Design system variables retrieved. Use ONLY these token values from FIGMA_AI_DESIGN_GUIDE for all UI generation — no other colors, spacing, fonts, radii, or shadows are allowed.",
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    return {
      found: false,
      prefix: null,
      tokens: {},
      prefixedTokens: {},
      error: errMsg,
    };
  }
}

// ─── update_design_variables ───────────────────────────────────────

/**
 * Update existing design variables AND sync changes back
 * to the FIGMA_AI_DESIGN_GUIDE frame (text + color swatches).
 * RESTRICTION: Only existing variables from the design guide can be updated.
 * Unknown variable names are rejected and returned in a "rejected" list.
 */
export async function updateDesignVariables(
  params: Record<string, unknown>,
): Promise<unknown> {
  try {
    const variables = params.variables as Record<string, string> | undefined;
    if (!variables || Object.keys(variables).length === 0) {
      return {
        error:
          "No variables provided. Pass a 'variables' object with key-value pairs, e.g. { primaryColor: '#3B82F6', borderRadius: 'rounded-2xl' }.",
      };
    }

    const collectionSuffix = (params.collectionSuffix as string) || "";
    const explicitPrefix = (params.prefix as string) || "";

    // Use explicit prefix if provided, otherwise auto-detect from guide frame
    const guideFrame = findDesignGuideFrame();
    const guidePrefix = guideFrame ? extractPrefixFromGuide(guideFrame) : "";
    const prefix = explicitPrefix || guidePrefix;

    // Build collection name with prefix
    let collectionName: string;
    if (prefix) {
      collectionName = collectionSuffix
        ? `DesignSystem/${prefix}/${collectionSuffix}`
        : `DesignSystem/${prefix}`;
    } else {
      collectionName = collectionSuffix
        ? `DesignSystem/${collectionSuffix}`
        : "DesignSystem";
    }

    // Find the collection — do NOT create if missing
    const collection = await findExistingCollection(collectionName);
    if (!collection) {
      return {
        error: `No "${collectionName}" variable collection found. Call save_design_variables first to create the collection.`,
      };
    }

    const modeId = collection.defaultModeId;
    const existingVars = await getCollectionVariables(collection);

    const updated: Record<
      string,
      {
        id: string;
        name: string;
        type: string;
        oldValue: unknown;
        newValue: unknown;
      }
    > = {};
    const rejected: Record<string, { reason: string }> = {};

    const keys = Object.keys(variables);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const newValue = variables[key];
      const { resolvedType, figmaValue } = classifyToken(key, newValue);

      // Build the prefixed key to look up in existing variables
      const prefixedKey = prefix ? `${prefix}/${key}` : key;

      const variable = existingVars.get(prefixedKey);
      if (variable) {
        const oldVal = variable.valuesByMode[modeId];
        let oldValueStr: unknown = oldVal;
        if (typeof oldVal === "object" && oldVal !== null && "r" in oldVal) {
          oldValueStr = rgbToHex(oldVal as { r: number; g: number; b: number });
        }

        // If type changed, recreate the variable
        if (variable.resolvedType !== resolvedType) {
          const varName = variable.name;
          variable.remove();
          const newVar = figma.variables.createVariable(
            varName,
            collection,
            resolvedType,
          );
          newVar.scopes = getScopesForToken(key, resolvedType);
          newVar.setValueForMode(modeId, figmaValue);
          updated[key] = {
            id: newVar.id,
            name: newVar.name,
            type: resolvedType,
            oldValue: oldValueStr,
            newValue: newValue,
          };
        } else {
          variable.setValueForMode(modeId, figmaValue);
          updated[key] = {
            id: variable.id,
            name: variable.name,
            type: resolvedType,
            oldValue: oldValueStr,
            newValue: newValue,
          };
        }
      } else {
        // REJECT unknown variable names — do NOT create new variables
        rejected[key] = {
          reason: `Variable "${prefixedKey}" not found in the DesignSystem collection. Only variables defined in FIGMA_AI_DESIGN_GUIDE can be updated. Use implement_design_system to add new variables.`,
        };
      }
    }

    // ── Sync changes back to the FIGMA_AI_DESIGN_GUIDE frame ─────
    // Only sync the variables that were actually updated (not rejected)
    const updatedVarsForSync: Record<string, string> = {};
    for (const key of Object.keys(updated)) {
      updatedVarsForSync[key] = variables[key];
    }
    const syncResult =
      Object.keys(updatedVarsForSync).length > 0
        ? await syncGuideFromVariables(updatedVarsForSync)
        : {
            synced: false,
            details: ["No variables were updated — nothing to sync"],
          };

    // Read back the full token map (bare names)
    const allVars = await getCollectionVariables(collection);
    const allTokens: Record<string, string> = {};
    for (const [name, v] of allVars) {
      const val = v.valuesByMode[modeId];
      const bareName =
        prefix && name.startsWith(`${prefix}/`)
          ? name.substring(prefix.length + 1)
          : name;
      if (typeof val === "string") {
        allTokens[bareName] = val;
      } else if (typeof val === "number") {
        allTokens[bareName] = String(val);
      } else if (typeof val === "object" && val !== null && "r" in val) {
        allTokens[bareName] = rgbToHex(
          val as { r: number; g: number; b: number },
        );
      }
    }

    return {
      success: true,
      prefix: prefix || null,
      collectionId: collection.id,
      collectionName: collection.name,
      updatedCount: Object.keys(updated).length,
      rejectedCount: Object.keys(rejected).length,
      updated,
      rejected,
      guideSynced: syncResult.synced,
      guideSyncDetails: syncResult.details,
      allTokens,
      message: `Design variables updated. ${Object.keys(updated).length} changed, ${Object.keys(rejected).length} rejected (not in design guide). Guide frame ${syncResult.synced ? "synced" : "not found (no sync)"}. Use allTokens for all subsequent UI generation.`,
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    return { error: `Failed to update design variables: ${errMsg}` };
  }
}

// ─── Sync guide frame from variable changes ────────────────────────

async function syncGuideFromVariables(
  changedVars: Record<string, string>,
): Promise<{ synced: boolean; details: string[] }> {
  const guideFrame = findDesignGuideFrame();
  if (!guideFrame) {
    return { synced: false, details: ["No FIGMA_AI_DESIGN_GUIDE frame found"] };
  }

  // Load fonts for text updates
  let fontFamily = "Inter";
  try {
    await figma.loadFontAsync({ family: "Inter", style: "Regular" });
  } catch {
    try {
      await figma.loadFontAsync({ family: "Roboto", style: "Regular" });
      fontFamily = "Roboto";
    } catch {
      return {
        synced: false,
        details: ["Could not load fonts for guide sync"],
      };
    }
  }

  const details: string[] = [];
  const keys = Object.keys(changedVars);

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const newValue = changedVars[key];

    // Find the row frame named "var-{key}"
    let rowFrame: FrameNode | null = null;
    for (const child of guideFrame.children) {
      if (child.type === "FRAME" && child.name === `var-${key}`) {
        rowFrame = child;
        break;
      }
    }

    // Also check legacy format "{section}-item" rows
    if (!rowFrame) {
      for (const child of guideFrame.children) {
        if (
          child.type === "FRAME" &&
          child.name.endsWith("-item") &&
          child.layoutMode === "HORIZONTAL"
        ) {
          const texts = child.children.filter(
            (c): c is TextNode => c.type === "TEXT",
          );
          if (texts.length >= 1) {
            const labelText = texts[0].characters.trim().replace(/:$/, "");
            if (labelText === key) {
              rowFrame = child as FrameNode;
              break;
            }
          }
        }
      }
    }

    if (!rowFrame) {
      details.push(`${key}: row not found in guide (variable updated only)`);
      continue;
    }

    // Find the value TextNode (second TEXT child)
    const textChildren = rowFrame.children.filter(
      (c): c is TextNode => c.type === "TEXT",
    );
    if (textChildren.length >= 2) {
      await figma.loadFontAsync(textChildren[1].fontName as FontName);
      textChildren[1].characters = newValue;
      details.push(`${key}: value text updated`);
    }

    // Update color swatch if present
    const hexVal = extractHex(newValue);
    if (hexVal) {
      for (const child of rowFrame.children) {
        if (child.type === "FRAME" && child.name.startsWith("swatch-")) {
          child.fills = [{ type: "SOLID", color: hexToRgb(hexVal) }];
          details.push(`${key}: swatch color updated`);
          break;
        }
      }
    }
  }

  return { synced: true, details };
}

// ─── Helpers ───────────────────────────────────────────────────────

function findDesignGuideFrame(): FrameNode | null {
  for (const child of figma.currentPage.children) {
    if (child.type === "FRAME" && child.name === "FIGMA_AI_DESIGN_GUIDE") {
      return child;
    }
  }
  return null;
}

async function findExistingCollection(
  name: string,
): Promise<VariableCollection | null> {
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  return collections.find((c) => c.name === name) ?? null;
}

async function getCollectionVariables(
  collection: VariableCollection,
): Promise<Map<string, Variable>> {
  const map = new Map<string, Variable>();
  const allVars = await figma.variables.getLocalVariablesAsync();
  for (const v of allVars) {
    if (v.variableCollectionId === collection.id) {
      map.set(v.name, v);
    }
  }
  return map;
}

/**
 * Walk the FIGMA_AI_DESIGN_GUIDE frame and extract variable → value pairs.
 * Supports both new template format (var-{key} row names) and legacy
 * ({section}-item row names with buildTokenKey derivation).
 */
function extractTokensFromGuide(frame: FrameNode): Record<string, string> {
  const tokens: Record<string, string> = {};
  let currentSection = "";

  for (const child of frame.children) {
    // Section headers and title
    if (child.type === "TEXT") {
      const text = child.characters.trim();
      if (text.startsWith("FIGMA AI DESIGN GUIDE")) continue;
      if (text.startsWith("Variables collection:")) continue;
      if (text === "RAW REQUIREMENTS") break;
      currentSection = text.toUpperCase();
      continue;
    }

    // New template format: row frames named "var-{variableName}"
    if (
      child.type === "FRAME" &&
      child.name.startsWith("var-") &&
      child.layoutMode === "HORIZONTAL"
    ) {
      const varName = child.name.substring(4); // strip "var-"
      const textChildren = child.children.filter(
        (c): c is TextNode => c.type === "TEXT",
      );
      if (textChildren.length >= 2) {
        const value = textChildren[1].characters.trim();
        if (varName && value) {
          tokens[varName] = value;
        }
      }
      continue;
    }

    // Legacy format: "{section}-item" rows
    if (
      child.type === "FRAME" &&
      child.name.endsWith("-item") &&
      child.layoutMode === "HORIZONTAL"
    ) {
      const textChildren = child.children.filter(
        (c): c is TextNode => c.type === "TEXT",
      );
      if (textChildren.length >= 2) {
        const rawLabel = textChildren[0].characters.trim().replace(/:$/, "");
        const value = textChildren[1].characters.trim();
        const tokenKey = buildTokenKey(currentSection, rawLabel);
        if (tokenKey && value) {
          tokens[tokenKey] = value;
        }
      }
    }
  }

  return tokens;
}

/**
 * Extract both the prefix (from the var-__prefix__ row) and all tokens
 * from the FIGMA_AI_DESIGN_GUIDE frame.
 */
function extractTokensAndPrefixFromGuide(frame: FrameNode): {
  tokens: Record<string, string>;
  prefix: string;
} {
  const tokens = extractTokensFromGuide(frame);
  const prefix = extractPrefixFromGuide(frame);

  // Remove the internal __prefix__ key from tokens if present
  delete tokens["__prefix__"];

  return { tokens, prefix };
}

/**
 * Read the prefix stored in the var-__prefix__ row inside the
 * FIGMA_AI_DESIGN_GUIDE frame. Returns empty string if not found.
 */
function extractPrefixFromGuide(frame: FrameNode): string {
  for (const child of frame.children) {
    if (
      child.type === "FRAME" &&
      child.name === "var-__prefix__" &&
      child.layoutMode === "HORIZONTAL"
    ) {
      const textChildren = child.children.filter(
        (c): c is TextNode => c.type === "TEXT",
      );
      if (textChildren.length >= 2) {
        return textChildren[1].characters.trim();
      }
    }
  }
  return "";
}

function buildTokenKey(section: string, label: string): string | null {
  const lowerLabel = label.toLowerCase().trim();
  if (lowerLabel === "note" || lowerLabel === "requirements") return null;

  const camelLabel = toCamelCase(lowerLabel);
  const lowerSection = section.toLowerCase().trim();

  if (lowerSection.includes("color")) {
    return lowerLabel.includes("color") ? camelLabel : camelLabel + "Color";
  }
  if (lowerSection.includes("font") || lowerSection.includes("typography")) {
    return lowerLabel.includes("font") || lowerLabel.includes("size")
      ? camelLabel
      : camelLabel + "Font";
  }
  if (lowerSection.includes("border") || lowerSection.includes("radi")) {
    return lowerLabel.includes("radius") || lowerLabel.includes("radii")
      ? camelLabel
      : camelLabel + "BorderRadius";
  }
  if (lowerSection.includes("spacing")) {
    return lowerLabel.includes("spacing") ||
      lowerLabel.includes("gap") ||
      lowerLabel.includes("padding")
      ? camelLabel
      : camelLabel + "Spacing";
  }
  if (lowerSection.includes("shadow")) {
    return lowerLabel.includes("shadow") ? camelLabel : camelLabel + "Shadow";
  }

  return toCamelCase(lowerSection) + capitalize(camelLabel);
}

function toCamelCase(str: string): string {
  return str
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((w, i) =>
      i === 0
        ? w.toLowerCase()
        : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
    )
    .join("");
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function classifyToken(
  key: string,
  value: string,
): { resolvedType: VariableResolvedDataType; figmaValue: VariableValue } {
  const hexMatch = value.match(/#([0-9A-Fa-f]{3,8})\b/);
  if (hexMatch) {
    return { resolvedType: "COLOR", figmaValue: hexToRgb(hexMatch[0]) };
  }
  const num = parseFloat(value);
  if (!isNaN(num) && String(num) === value.trim()) {
    return { resolvedType: "FLOAT", figmaValue: num };
  }
  return { resolvedType: "STRING", figmaValue: value };
}

function getScopesForToken(
  key: string,
  resolvedType: VariableResolvedDataType,
): VariableScope[] {
  const lower = key.toLowerCase();
  if (resolvedType === "COLOR") {
    if (lower.includes("text") || lower.includes("heading"))
      return ["TEXT_FILL"];
    if (lower.includes("border") || lower.includes("stroke"))
      return ["STROKE_COLOR"];
    if (
      lower.includes("bg") ||
      lower.includes("background") ||
      lower.includes("card") ||
      lower.includes("surface")
    )
      return ["FRAME_FILL", "SHAPE_FILL"];
    return ["ALL_FILLS"];
  }
  if (resolvedType === "FLOAT") {
    if (lower.includes("radius")) return ["CORNER_RADIUS"];
    if (lower.includes("gap") || lower.includes("spacing")) return ["GAP"];
    if (lower.includes("font")) return ["FONT_SIZE"];
    return ["ALL_SCOPES"];
  }
  return ["ALL_SCOPES"];
}

function extractHex(value: string): string | null {
  const m = value.match(/#([0-9A-Fa-f]{3,8})\b/);
  return m ? m[0] : null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  let r: number, g: number, b: number;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16) / 255;
    g = parseInt(clean[1] + clean[1], 16) / 255;
    b = parseInt(clean[2] + clean[2], 16) / 255;
  } else {
    r = parseInt(clean.substring(0, 2), 16) / 255;
    g = parseInt(clean.substring(2, 4), 16) / 255;
    b = parseInt(clean.substring(4, 6), 16) / 255;
  }
  return { r: r || 0, g: g || 0, b: b || 0 };
}

function padHex(s: string): string {
  return s.length < 2 ? "0" + s : s;
}

function rgbToHex(color: { r: number; g: number; b: number }): string {
  const r = padHex(Math.round(color.r * 255).toString(16));
  const g = padHex(Math.round(color.g * 255).toString(16));
  const b = padHex(Math.round(color.b * 255).toString(16));
  return `#${r}${g}${b}`;
}
