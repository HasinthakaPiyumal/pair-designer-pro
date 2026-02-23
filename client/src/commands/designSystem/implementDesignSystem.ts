/// <reference types="@figma/plugin-typings" />

// ─── Design System Template ────────────────────────────────────────
// Fixed sections with their expected variable names.
// The LLM provides values in a `tokens` record; the template maps them
// into sections for the visual guide frame.

interface TemplateSection {
  title: string;
  /** Variable keys that belong in this section (order preserved). */
  keys: string[];
  isColor: boolean;
}

const TEMPLATE_SECTIONS: TemplateSection[] = [
  {
    title: "COLORS",
    keys: [
      "primaryColor",
      "secondaryColor",
      "accentColor",
      "bgColor",
      "cardBgColor",
      "surfaceColor",
      "textColor",
      "headingColor",
      "mutedTextColor",
      "borderColor",
      "successColor",
      "warningColor",
      "errorColor",
    ],
    isColor: true,
  },
  {
    title: "TYPOGRAPHY",
    keys: [
      "fontFamily",
      "headingFontSize",
      "bodyFontSize",
      "smallFontSize",
      "fontWeight",
    ],
    isColor: false,
  },
  {
    title: "SPACING",
    keys: ["spacing", "padding", "gap", "containerPadding"],
    isColor: false,
  },
  {
    title: "BORDER RADII",
    keys: ["borderRadius", "cardRadius", "buttonRadius"],
    isColor: false,
  },
  {
    title: "SHADOWS",
    keys: ["shadow", "cardShadow"],
    isColor: false,
  },
];

// ────────────────────────────────────────────────────────────────────

export async function implementDesignSystem(
  params: Record<string, unknown>,
): Promise<unknown> {
  const requirements = (params.requirements as string) || "";
  const tokens = (params.tokens as Record<string, string>) || {};
  const prefix = (params.prefix as string) || "";
  const collectionSuffix = (params.collectionSuffix as string) || "";

  if (Object.keys(tokens).length === 0 && !requirements) {
    return {
      error:
        "Missing parameters. Provide 'tokens' (structured key-value pairs) and optionally 'requirements' (free-text description).",
    };
  }

  if (!prefix) {
    return {
      error:
        "Missing 'prefix' parameter. A prefix is required to namespace design variables (e.g. 'myapp', 'dashboard'). Ask the user for a project/brand name to use as prefix.",
    };
  }

  // ── Load fonts ──────────────────────────────────────────────────
  let fontFamily = "Inter";
  try {
    await figma.loadFontAsync({ family: "Inter", style: "Regular" });
    await figma.loadFontAsync({ family: "Inter", style: "Bold" });
  } catch {
    try {
      await figma.loadFontAsync({ family: "Roboto", style: "Regular" });
      await figma.loadFontAsync({ family: "Roboto", style: "Bold" });
      fontFamily = "Roboto";
    } catch {
      return {
        error:
          "Could not load fonts (Inter or Roboto). Please ensure at least one of these font families is available.",
      };
    }
  }

  const bold = { family: fontFamily, style: "Bold" } as FontName;
  const regular = { family: fontFamily, style: "Regular" } as FontName;

  // ── Remove existing guide frame (if re-creating) ───────────────
  for (const child of figma.currentPage.children) {
    if (child.type === "FRAME" && child.name === "FIGMA_AI_DESIGN_GUIDE") {
      child.remove();
      break;
    }
  }

  // ── Create the main guide frame ─────────────────────────────────
  const frame = figma.createFrame();
  frame.name = "FIGMA_AI_DESIGN_GUIDE";
  frame.x = 0;
  frame.y = -800;
  frame.resize(860, 100);
  frame.layoutMode = "VERTICAL";
  frame.primaryAxisSizingMode = "AUTO";
  frame.counterAxisSizingMode = "FIXED";
  frame.paddingTop = 40;
  frame.paddingRight = 40;
  frame.paddingBottom = 40;
  frame.paddingLeft = 40;
  frame.itemSpacing = 20;
  frame.fills = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];

  // ── Title ───────────────────────────────────────────────────────
  const titleParts = ["FIGMA AI DESIGN GUIDE"];
  if (prefix) titleParts.push(`[${prefix}]`);
  if (collectionSuffix) titleParts.push(`— ${collectionSuffix}`);
  const titleStr = titleParts.join(" ");
  const title = mkText(titleStr, bold, 28);
  frame.appendChild(title);

  // Collection info subtitle
  const collectionName = collectionSuffix
    ? `DesignSystem/${prefix}/${collectionSuffix}`
    : `DesignSystem/${prefix}`;
  const subtitle = mkText(
    `Variables collection: ${collectionName}`,
    regular,
    13,
    { r: 0.45, g: 0.45, b: 0.45 },
  );
  frame.appendChild(subtitle);

  // Prefix metadata row — stored so save_design_variables can read it back
  const prefixRow = figma.createFrame();
  prefixRow.name = "var-__prefix__";
  prefixRow.layoutMode = "HORIZONTAL";
  prefixRow.primaryAxisSizingMode = "AUTO";
  prefixRow.counterAxisSizingMode = "AUTO";
  prefixRow.itemSpacing = 12;
  prefixRow.counterAxisAlignItems = "CENTER";
  prefixRow.fills = [];
  const prefixLabel = mkText("prefix:", bold, 15);
  prefixRow.appendChild(prefixLabel);
  const prefixValue = mkText(prefix, regular, 15);
  prefixRow.appendChild(prefixValue);
  frame.appendChild(prefixRow);

  // ── Separator ───────────────────────────────────────────────────
  const sep = figma.createFrame();
  sep.name = "separator";
  sep.resize(780, 2);
  sep.fills = [{ type: "SOLID", color: { r: 0.85, g: 0.85, b: 0.85 } }];
  frame.appendChild(sep);

  // ── Build sections from template ────────────────────────────────
  const placedKeys = new Set<string>();

  for (const section of TEMPLATE_SECTIONS) {
    // Only include keys that actually have values
    const sectionKeys = section.keys.filter((k) => tokens[k] !== undefined);

    // Also find any extra tokens that match section heuristic but aren't in template
    const extraKeys: string[] = [];
    const allTokenKeys = Object.keys(tokens);
    for (let i = 0; i < allTokenKeys.length; i++) {
      const k = allTokenKeys[i];
      if (placedKeys.has(k) || sectionKeys.indexOf(k) >= 0) continue;
      if (matchesSection(k, section.title)) {
        extraKeys.push(k);
      }
    }

    const allKeys = sectionKeys.concat(extraKeys);
    if (allKeys.length === 0) continue;

    // Section header
    const header = mkText(section.title, bold, 18);
    frame.appendChild(header);

    for (let ki = 0; ki < allKeys.length; ki++) {
      const key = allKeys[ki];
      const value = tokens[key];
      placedKeys.add(key);

      const row = figma.createFrame();
      row.name = `var-${key}`;
      row.layoutMode = "HORIZONTAL";
      row.primaryAxisSizingMode = "AUTO";
      row.counterAxisSizingMode = "AUTO";
      row.itemSpacing = 12;
      row.counterAxisAlignItems = "CENTER";
      row.fills = [];

      // Variable name label (bold)
      const label = mkText(`${key}:`, bold, 15);
      row.appendChild(label);

      // Value text
      const valText = mkText(value, regular, 15);
      row.appendChild(valText);

      // Color swatch
      if (section.isColor || isHexColor(value)) {
        const hex = extractHex(value);
        if (hex) {
          const swatch = figma.createFrame();
          swatch.name = `swatch-${key}`;
          swatch.resize(28, 28);
          swatch.cornerRadius = 6;
          swatch.fills = [{ type: "SOLID", color: hexToRgb(hex) }];
          row.appendChild(swatch);
        }
      }

      frame.appendChild(row);
    }

    // Section spacer
    const spacer = figma.createFrame();
    spacer.name = "spacer";
    spacer.resize(780, 1);
    spacer.fills = [];
    frame.appendChild(spacer);
  }

  // ── Any remaining tokens (not matched to template sections) ────
  const remainingKeys: string[] = [];
  const allTK = Object.keys(tokens);
  for (let i = 0; i < allTK.length; i++) {
    if (!placedKeys.has(allTK[i])) remainingKeys.push(allTK[i]);
  }

  if (remainingKeys.length > 0) {
    const otherHeader = mkText("OTHER", bold, 18);
    frame.appendChild(otherHeader);
    for (let i = 0; i < remainingKeys.length; i++) {
      const key = remainingKeys[i];
      const value = tokens[key];
      placedKeys.add(key);

      const row = figma.createFrame();
      row.name = `var-${key}`;
      row.layoutMode = "HORIZONTAL";
      row.primaryAxisSizingMode = "AUTO";
      row.counterAxisSizingMode = "AUTO";
      row.itemSpacing = 12;
      row.counterAxisAlignItems = "CENTER";
      row.fills = [];

      const label = mkText(`${key}:`, bold, 15);
      row.appendChild(label);
      const valText = mkText(value, regular, 15);
      row.appendChild(valText);
      if (isHexColor(value)) {
        const hex = extractHex(value);
        if (hex) {
          const swatch = figma.createFrame();
          swatch.name = `swatch-${key}`;
          swatch.resize(28, 28);
          swatch.cornerRadius = 6;
          swatch.fills = [{ type: "SOLID", color: hexToRgb(hex) }];
          row.appendChild(swatch);
        }
      }
      frame.appendChild(row);
    }
    const spacer = figma.createFrame();
    spacer.name = "spacer";
    spacer.resize(780, 1);
    spacer.fills = [];
    frame.appendChild(spacer);
  }

  // ── Raw requirements reference ──────────────────────────────────
  if (requirements) {
    const rawHeader = mkText("RAW REQUIREMENTS", bold, 14);
    frame.appendChild(rawHeader);
    const rawText = mkText(requirements, regular, 12, {
      r: 0.35,
      g: 0.35,
      b: 0.35,
    });
    rawText.resize(780, rawText.height);
    rawText.textAutoResize = "HEIGHT";
    frame.appendChild(rawText);
  }

  figma.currentPage.appendChild(frame);

  // ── Create / update Figma Variables simultaneously ──────────────
  let variableResult: Record<
    string,
    { id: string; name: string; type: string; value: string }
  > = {};
  let collectionId = "";

  try {
    const result = await createOrUpdateVariableCollection(
      tokens,
      collectionName,
      prefix,
    );
    variableResult = result.savedVariables;
    collectionId = result.collectionId;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      success: true,
      frameId: frame.id,
      frameName: frame.name,
      prefix,
      collectionSuffix: collectionSuffix || null,
      variableError: `Guide frame created but variable creation failed: ${errMsg}`,
    };
  }

  return {
    success: true,
    frameId: frame.id,
    frameName: frame.name,
    prefix,
    collectionId,
    collectionName,
    collectionSuffix: collectionSuffix || null,
    variableCount: Object.keys(variableResult).length,
    tokens,
    variables: variableResult,
    message: `Design system created with prefix "${prefix}" and ${Object.keys(variableResult).length} variables in "${collectionName}" collection. All variables are prefixed as "${prefix}/{name}". Guide frame and variables are synced. Use get_design_variables to retrieve them.`,
  };
}

// ─── Create or update variable collection ──────────────────────────

async function createOrUpdateVariableCollection(
  tokens: Record<string, string>,
  collectionName: string,
  prefix: string,
): Promise<{
  collectionId: string;
  savedVariables: Record<
    string,
    { id: string; name: string; type: string; value: string }
  >;
}> {
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  let collection = collections.find((c) => c.name === collectionName) || null;

  if (!collection) {
    collection = figma.variables.createVariableCollection(collectionName);
  }

  const modeId = collection.defaultModeId;

  // Get existing variables
  const existingVars = new Map<string, Variable>();
  const allVars = await figma.variables.getLocalVariablesAsync();
  for (const v of allVars) {
    if (v.variableCollectionId === collection.id) {
      existingVars.set(v.name, v);
    }
  }

  const savedVariables: Record<
    string,
    { id: string; name: string; type: string; value: string }
  > = {};

  const keys = Object.keys(tokens);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const value = tokens[key];
    const { resolvedType, figmaValue } = classifyToken(key, value);

    // Prefix variable names: "myapp/primaryColor"
    const prefixedKey = prefix ? `${prefix}/${key}` : key;

    let variable = existingVars.get(prefixedKey);
    if (variable) {
      // If type changed, recreate
      if (variable.resolvedType !== resolvedType) {
        variable.remove();
        variable = figma.variables.createVariable(
          prefixedKey,
          collection,
          resolvedType,
        );
        variable.scopes = getScopesForToken(key, resolvedType);
      }
    } else {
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
      value,
    };
  }

  return { collectionId: collection.id, savedVariables };
}

// ─── Helpers ───────────────────────────────────────────────────────

function mkText(
  text: string,
  font: FontName,
  size: number,
  color?: { r: number; g: number; b: number },
): TextNode {
  const node = figma.createText();
  node.fontName = font;
  node.fontSize = size;
  node.characters = text;
  node.fills = [{ type: "SOLID", color: color || { r: 0.1, g: 0.1, b: 0.1 } }];
  return node;
}

function matchesSection(key: string, sectionTitle: string): boolean {
  const lower = key.toLowerCase();
  const sec = sectionTitle.toLowerCase();
  if (sec === "colors")
    return (
      lower.includes("color") || lower.includes("bg") || lower.includes("fill")
    );
  if (sec === "typography")
    return (
      lower.includes("font") ||
      lower.includes("size") ||
      lower.includes("weight")
    );
  if (sec === "spacing")
    return (
      lower.includes("spacing") ||
      lower.includes("gap") ||
      lower.includes("padding") ||
      lower.includes("margin")
    );
  if (sec === "border radii")
    return lower.includes("radius") || lower.includes("radii");
  if (sec === "shadows") return lower.includes("shadow");
  return false;
}

function isHexColor(value: string): boolean {
  return /#[0-9A-Fa-f]{3,8}\b/.test(value);
}

function extractHex(value: string): string | null {
  const m = value.match(/#([0-9A-Fa-f]{3,8})\b/);
  return m ? m[0] : null;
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
