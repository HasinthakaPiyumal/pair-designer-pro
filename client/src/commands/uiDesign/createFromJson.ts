/// <reference types="@figma/plugin-typings" />

/** All Figma node types the engine can create. */
type FigmaNodeType =
  | "FRAME"
  | "TEXT"
  | "RECTANGLE"
  | "ELLIPSE"
  | "LINE"
  | "STAR"
  | "POLYGON"
  | "VECTOR"
  | "COMPONENT"
  | "INSTANCE";

interface FigmaNodeDescriptor {
  type: FigmaNodeType;
  name: string;
  properties: Record<string, unknown>;
  children?: FigmaNodeDescriptor[];
}

/**
 * Convert gradient direction string to Figma gradientTransform matrix.
 * The transform is a 2x3 matrix [[a,b,c],[d,e,f]] mapping gradient line onto 0..1 space.
 */
function directionToGradientTransform(direction?: string): Transform {
  // Default: left to right
  const transforms: Record<string, Transform> = {
    "to-r": [
      [1, 0, 0],
      [0, 1, 0],
    ],
    "to-l": [
      [-1, 0, 1],
      [0, 1, 0],
    ],
    "to-b": [
      [0, 1, 0],
      [-1, 0, 1],
    ],
    "to-t": [
      [0, -1, 1],
      [1, 0, 0],
    ],
    "to-br": [
      [0.7071, 0.7071, 0],
      [-0.7071, 0.7071, 0],
    ],
    "to-bl": [
      [-0.7071, 0.7071, 1],
      [-0.7071, -0.7071, 1],
    ],
    "to-tr": [
      [0.7071, -0.7071, 0],
      [0.7071, 0.7071, 0],
    ],
    "to-tl": [
      [-0.7071, -0.7071, 1],
      [0.7071, -0.7071, 0],
    ],
  };
  return transforms[direction ?? "to-r"] ?? transforms["to-r"];
}

/**
 * Convert our descriptor fills array to Figma Paint[].
 * Handles both SOLID and GRADIENT_LINEAR fills.
 */
function convertFills(fills: Array<Record<string, unknown>>): Paint[] {
  return fills.map((f) => {
    if (f.type === "GRADIENT_LINEAR") {
      const stops = (f.gradientStops as Array<Record<string, unknown>>) ?? [];
      const gradientStops: ColorStop[] = stops.map((s) => {
        const c = s.color as { r: number; g: number; b: number; a: number };
        return {
          color: { r: c.r, g: c.g, b: c.b, a: c.a ?? 1 },
          position: (s.position as number) ?? 0,
        };
      });
      // Ensure at least 2 stops
      if (gradientStops.length < 2) {
        if (gradientStops.length === 0) {
          gradientStops.push({
            color: { r: 0, g: 0, b: 0, a: 1 },
            position: 0,
          });
          gradientStops.push({
            color: { r: 1, g: 1, b: 1, a: 1 },
            position: 1,
          });
        } else {
          gradientStops.push({ color: gradientStops[0].color, position: 1 });
        }
      }
      // Sort by position
      gradientStops.sort((a, b) => a.position - b.position);
      return {
        type: "GRADIENT_LINEAR",
        gradientTransform: directionToGradientTransform(
          f.gradientDirection as string,
        ),
        gradientStops,
      } as GradientPaint;
    }
    // SOLID fill — explicitly handle fill-level opacity
    if (f.opacity !== undefined) {
      return {
        type: "SOLID",
        color: f.color,
        opacity: f.opacity,
      } as unknown as SolidPaint;
    }
    return f as unknown as SolidPaint;
  });
}

/**
 * Cache of local Figma COLOR variables keyed by their name.
 * Scoped to the DesignSystem/{prefix} collection detected from
 * the FIGMA_AI_DESIGN_GUIDE frame on the current page.
 * Built once per createFromJson call so variable lookups are O(1).
 */
let colorVariableCache: Map<string, Variable> | null = null;

/**
 * Detect the design-system prefix from the FIGMA_AI_DESIGN_GUIDE frame.
 */
function detectDesignPrefix(): string {
  for (const child of figma.currentPage.children) {
    if (child.type === "FRAME" && child.name === "FIGMA_AI_DESIGN_GUIDE") {
      // Look for the var-__prefix__ row
      for (const row of (child as FrameNode).children) {
        if (
          row.type === "FRAME" &&
          row.name === "var-__prefix__" &&
          row.layoutMode === "HORIZONTAL"
        ) {
          const textChildren = (row as FrameNode).children.filter(
            (c): c is TextNode => c.type === "TEXT",
          );
          if (textChildren.length >= 2) {
            return textChildren[1].characters.trim();
          }
        }
      }
      break;
    }
  }
  return "";
}

/**
 * Build (or rebuild) the color variable cache from the correct
 * DesignSystem/{prefix} collection only. Falls back to all COLOR
 * variables if no collection is found (shouldn't happen normally).
 */
async function buildColorVariableCache(): Promise<Map<string, Variable>> {
  const cache = new Map<string, Variable>();

  // Find the correct collection based on the design guide prefix
  const prefix = detectDesignPrefix();
  let targetCollectionId: string | null = null;

  if (prefix) {
    const collectionName = `DesignSystem/${prefix}`;
    const collections =
      await figma.variables.getLocalVariableCollectionsAsync();
    for (const col of collections) {
      if (col.name === collectionName) {
        targetCollectionId = col.id;
        break;
      }
    }
  }

  const allVars = await figma.variables.getLocalVariablesAsync("COLOR");
  for (const v of allVars) {
    // Filter to only variables from the target collection when found
    if (targetCollectionId && v.variableCollectionId !== targetCollectionId) {
      continue;
    }

    // Store by full name: "prefix/primaryColor"
    cache.set(v.name, v);
    // Also store by bare name (after last "/"): "primaryColor"
    const slashIdx = v.name.lastIndexOf("/");
    if (slashIdx >= 0) {
      const bare = v.name.substring(slashIdx + 1);
      if (!cache.has(bare)) {
        cache.set(bare, v);
      }
    }
  }
  return cache;
}

/**
 * Look up a color variable by name. Tries exact match first,
 * then bare name, then case-insensitive search.
 */
function findColorVariable(varName: string): Variable | undefined {
  if (!colorVariableCache) return undefined;
  // Exact match
  let v = colorVariableCache.get(varName);
  if (v) return v;
  // Bare name (strip prefix if provided in the attribute)
  const slashIdx = varName.lastIndexOf("/");
  if (slashIdx >= 0) {
    v = colorVariableCache.get(varName.substring(slashIdx + 1));
    if (v) return v;
  }
  // Case-insensitive fallback
  const lower = varName.toLowerCase();
  for (const [key, val] of colorVariableCache) {
    if (key.toLowerCase() === lower) return val;
  }
  return undefined;
}

/**
 * Bind a Figma color variable to a node's fill or stroke paint.
 * Uses Figma's setBoundVariable API on the first SOLID paint.
 *
 * @param node  The Figma scene node
 * @param varName  The variable name (e.g. "prefix/primaryColor" or "primaryColor")
 * @param field  "fills" | "strokes" — which paint array to bind
 */
function bindColorVariableToNode(
  node: SceneNode,
  varName: string,
  field: "fills" | "strokes",
): void {
  const variable = findColorVariable(varName);
  if (!variable) return;

  try {
    if (!(field in node)) return;
    const paintable = node as SceneNode & {
      [K in typeof field]: readonly Paint[];
    };
    const paints = paintable[field];
    if (!paints || paints.length === 0) return;

    // Bind the variable to the first SOLID paint's color
    const firstPaint = paints[0];
    if (firstPaint.type !== "SOLID") return;

    // Create a new paint with the variable bound
    const boundPaint = figma.variables.setBoundVariableForPaint(
      firstPaint as SolidPaint,
      "color",
      variable,
    );
    // Replace the first paint with the bound version
    const newPaints = [...paints];
    newPaints[0] = boundPaint;
    (paintable as any)[field] = newPaints;
  } catch {
    // Variable binding not supported or failed — color value still works as fallback
  }
}

export async function createFromJson(
  params: Record<string, unknown>,
): Promise<unknown> {
  const tree = params.tree as FigmaNodeDescriptor;
  const requestedName = params.name as string | undefined;
  const targetNodeId = params.targetNodeId as string | undefined;
  const position = params.position as
    | "top"
    | "bottom"
    | "left"
    | "right"
    | "inside"
    | undefined;

  if (!tree) {
    return { error: "Missing required parameter: tree" };
  }

  try {
    // Load default font
    await loadDefaultFont();

    // Build color variable cache for binding design tokens
    colorVariableCache = await buildColorVariableCache();

    // Recursively create the node tree
    const rootNode = await createNode(tree);

    if (requestedName && requestedName.trim().length > 0) {
      rootNode.name = requestedName.trim();
    }

    if (!rootNode) {
      return { error: "Failed to create root node from JSON tree" };
    }

    // Handle positioning relative to a target node
    if (targetNodeId) {
      const targetNode = await figma.getNodeByIdAsync(targetNodeId);
      if (!targetNode) {
        // Still create the node, but warn about missing target
        figma.currentPage.appendChild(rootNode);
        return {
          nodeId: rootNode.id,
          name: rootNode.name,
          warning: `Target node ${targetNodeId} not found. Node placed at page root.`,
        };
      }

      const target = targetNode as SceneNode;

      switch (position) {
        case "inside":
          if ("appendChild" in target) {
            const targetFrame = target as FrameNode;
            targetFrame.appendChild(rootNode);
            // Apply layout sizing (FILL/HUG) on the root node now that it has a parent
            applyChildLayoutSizing(rootNode, tree.properties ?? {});

            // Auto-stretch: mirror CSS block-level default (align-items: stretch).
            // If the parent has auto-layout and the root node has no explicit
            // cross-axis sizing, stretch it to fill the parent's cross axis.
            if (
              "layoutMode" in targetFrame &&
              targetFrame.layoutMode !== "NONE"
            ) {
              autoStretchChildInParent(
                rootNode,
                targetFrame,
                tree.properties ?? {},
              );
            } else if (
              "layoutMode" in targetFrame &&
              targetFrame.layoutMode === "NONE"
            ) {
              // Fallback: FILL sizing is not supported in non-auto-layout parents.
              // Manually resize the root node to match the parent's content area.
              applyFillFallbackInNonAutoLayout(
                rootNode,
                targetFrame,
                tree.properties ?? {},
              );
            }
          } else {
            // Can't append inside non-container; place next to it
            figma.currentPage.appendChild(rootNode);
            rootNode.x = target.x;
            rootNode.y = target.y;
          }
          break;

        case "top":
          figma.currentPage.appendChild(rootNode);
          rootNode.x = target.x;
          rootNode.y = target.y - rootNode.height - 20;
          break;

        case "bottom":
          figma.currentPage.appendChild(rootNode);
          rootNode.x = target.x;
          rootNode.y =
            target.y +
            ("height" in target ? (target as FrameNode).height : 0) +
            20;
          break;

        case "left":
          figma.currentPage.appendChild(rootNode);
          rootNode.x = target.x - rootNode.width - 20;
          rootNode.y = target.y;
          break;

        case "right":
          figma.currentPage.appendChild(rootNode);
          rootNode.x =
            target.x +
            ("width" in target ? (target as FrameNode).width : 0) +
            20;
          rootNode.y = target.y;
          break;

        default:
          figma.currentPage.appendChild(rootNode);
          rootNode.x = target.x;
          rootNode.y = target.y;
          break;
      }
    } else {
      figma.currentPage.appendChild(rootNode);

      // Auto-position: place to the right of the rightmost existing top-level frame
      positionAvoidingCollisions(rootNode);
    }

    // After the tree is placed in the document, Figma resolves all FILL sizes
    // and auto-layout. Now apply deferred aspect ratios (needs final widths),
    // then fix absolute children whose right/bottom offsets were calculated
    // against pre-layout parent dimensions.
    resolveAspectRatios(rootNode);
    resolveAbsoluteOffsets(rootNode);

    return {
      nodeId: rootNode.id,
      name: rootNode.name,
      x: rootNode.x,
      y: rootNode.y,
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    return { error: `Failed to create nodes from JSON: ${errMsg}` };
  }
}

/**
 * After the entire node tree has been placed in the document and Figma has
 * resolved auto-layout (FILL sizes, etc.), traverse the tree and apply
 * aspect ratios by computing height = width × ratio on every frame that
 * stored an __aspectRatio via plugin data.
 */
function resolveAspectRatios(node: SceneNode): void {
  if (!("children" in node)) return;
  const container = node as FrameNode;

  // Process this node first (it may itself have an aspect ratio)
  try {
    const arStr = container.getPluginData("__aspectRatio");
    if (arStr) {
      const ratio = parseFloat(arStr);
      if (!isNaN(ratio) && ratio > 0) {
        const w = container.width;
        const desiredH = Math.round(w * ratio);
        container.resize(w, desiredH);

        // Lock the counter-axis so auto-layout doesn't shrink it back to HUG
        if (container.layoutMode === "HORIZONTAL") {
          container.counterAxisSizingMode = "FIXED";
        } else if (container.layoutMode === "VERTICAL") {
          container.primaryAxisSizingMode = "FIXED";
        }
      }
      container.setPluginData("__aspectRatio", ""); // clean up
    }
  } catch {
    // Node may not support pluginData
  }

  // Recurse into children
  for (const child of container.children) {
    resolveAspectRatios(child);
  }
}

/**
 * After the entire node tree has been placed in the document and Figma has
 * resolved auto-layout (FILL sizes, etc.), traverse the tree and re-compute
 * absolute children whose right/bottom offsets were calculated against
 * incorrect (pre-layout) parent dimensions.
 */
function resolveAbsoluteOffsets(node: SceneNode): void {
  if (!("children" in node)) return;
  const container = node as FrameNode;
  for (const child of container.children) {
    try {
      const rightStr = child.getPluginData("__rightOffset");
      const bottomStr = child.getPluginData("__bottomOffset");
      const xPctStr = child.getPluginData("__xPercent");
      const yPctStr = child.getPluginData("__yPercent");
      const xPixelOffStr = child.getPluginData("__xPixelOffset");
      const yPixelOffStr = child.getPluginData("__yPixelOffset");
      const txPctStr = child.getPluginData("__translateXPercent");
      const tyPctStr = child.getPluginData("__translateYPercent");
      const txStr = child.getPluginData("__translateX");
      const tyStr = child.getPluginData("__translateY");
      const absFillH = child.getPluginData("__absoluteFillH");
      const absFillV = child.getPluginData("__absoluteFillV");

      const childW = "width" in child ? (child as FrameNode).width : 0;
      const childH = "height" in child ? (child as FrameNode).height : 0;

      // Resolve percentage-based positions (from fraction classes like top-1/2, left-1/2)
      if (xPctStr) {
        const pct = parseFloat(xPctStr);
        if (!isNaN(pct)) {
          const pctX = container.width * (pct / 100);
          const pixelOffset = xPixelOffStr ? parseFloat(xPixelOffStr) : 0;
          child.x = pctX + (isNaN(pixelOffset) ? 0 : pixelOffset);
        }
        child.setPluginData("__xPercent", "");
        child.setPluginData("__xPixelOffset", "");
      }
      if (yPctStr) {
        const pct = parseFloat(yPctStr);
        if (!isNaN(pct)) {
          const pctY = container.height * (pct / 100);
          const pixelOffset = yPixelOffStr ? parseFloat(yPixelOffStr) : 0;
          child.y = pctY + (isNaN(pixelOffset) ? 0 : pixelOffset);
        }
        child.setPluginData("__yPercent", "");
        child.setPluginData("__yPixelOffset", "");
      }

      // Resolve translate offsets (from -translate-x-1/2, -translate-y-1/2, etc.)
      // These move the element relative to its OWN dimensions.
      if (txPctStr) {
        const pct = parseFloat(txPctStr);
        if (!isNaN(pct)) {
          child.x += childW * (pct / 100);
        }
        child.setPluginData("__translateXPercent", "");
      }
      if (tyPctStr) {
        const pct = parseFloat(tyPctStr);
        if (!isNaN(pct)) {
          child.y += childH * (pct / 100);
        }
        child.setPluginData("__translateYPercent", "");
      }
      if (txStr) {
        const px = parseFloat(txStr);
        if (!isNaN(px)) {
          child.x += px;
        }
        child.setPluginData("__translateX", "");
      }
      if (tyStr) {
        const px = parseFloat(tyStr);
        if (!isNaN(px)) {
          child.y += px;
        }
        child.setPluginData("__translateY", "");
      }

      if (rightStr) {
        const rightOffset = parseFloat(rightStr);
        if (!isNaN(rightOffset)) {
          // Check if both left and right offsets are stored (inset / stretch scenario)
          const leftStr = child.getPluginData("__leftOffset");
          if (leftStr) {
            const leftOffset = parseFloat(leftStr);
            if (!isNaN(leftOffset)) {
              // Both edges defined: resize the child to fill between them
              const targetW = container.width - leftOffset - rightOffset;
              if (targetW > 0 && "resize" in child) {
                (child as FrameNode).resize(
                  targetW,
                  "height" in child ? (child as FrameNode).height : 0,
                );
              }
              child.x = leftOffset;
            }
            child.setPluginData("__leftOffset", "");
          } else {
            child.x = container.width - childW - rightOffset;
          }
        }
        child.setPluginData("__rightOffset", ""); // clean up
      }
      if (bottomStr) {
        const bottomOffset = parseFloat(bottomStr);
        if (!isNaN(bottomOffset)) {
          // Check if both top and bottom offsets are stored (inset / stretch scenario)
          const topStr = child.getPluginData("__topOffset");
          if (topStr) {
            const topOffset = parseFloat(topStr);
            if (!isNaN(topOffset)) {
              // Both edges defined: resize the child to fill between them
              const targetH = container.height - topOffset - bottomOffset;
              if (targetH > 0 && "resize" in child) {
                (child as FrameNode).resize(
                  "width" in child ? (child as FrameNode).width : 0,
                  targetH,
                );
              }
              child.y = topOffset;
            }
            child.setPluginData("__topOffset", "");
          } else {
            child.y = container.height - childH - bottomOffset;
          }
        }
        child.setPluginData("__bottomOffset", ""); // clean up
      }

      // Resolve deferred FILL sizing for absolute children.
      // At initial creation time, the parent may not have had its final dimensions,
      // so the explicit resize was computed against incorrect parent width/height.
      // Now the parent has been laid out, so we resize to the correct dimensions.
      if (absFillH && "resize" in child) {
        const parentContentW =
          container.width -
          (container.paddingLeft ?? 0) -
          (container.paddingRight ?? 0);
        if (parentContentW > 0) {
          (child as FrameNode).resize(
            parentContentW,
            "height" in child ? (child as FrameNode).height : 0,
          );
        }
        child.setPluginData("__absoluteFillH", "");
      }
      if (absFillV && "resize" in child) {
        const parentContentH =
          container.height -
          (container.paddingTop ?? 0) -
          (container.paddingBottom ?? 0);
        if (parentContentH > 0) {
          (child as FrameNode).resize(
            "width" in child ? (child as FrameNode).width : 0,
            parentContentH,
          );
        }
        child.setPluginData("__absoluteFillV", "");
      }
    } catch {
      // Node may not support pluginData
    }
    // Recurse into children
    resolveAbsoluteOffsets(child);
  }
}

/**
 * Auto-stretch a child node along the parent's cross axis if the child
 * has no explicit cross-axis sizing. This mirrors CSS's default
 * align-items: stretch behaviour for flex containers.
 */
function autoStretchChildInParent(
  node: SceneNode,
  parentFrame: FrameNode,
  props: Record<string, unknown>,
): void {
  if (!("layoutSizingHorizontal" in node)) return;
  const frameNode = node as FrameNode;
  const parentLayout = parentFrame.layoutMode; // "HORIZONTAL" | "VERTICAL"

  if (parentLayout === "VERTICAL") {
    // Cross axis is horizontal. Stretch if no explicit horizontal sizing.
    const hasExplicitH =
      props.layoutSizingHorizontal === "FILL" ||
      props.layoutSizingHorizontal === "FIXED" ||
      props.layoutSizingHorizontal === "HUG" ||
      (props.layoutSizingHorizontal === undefined && props.width !== undefined);
    if (!hasExplicitH) {
      try {
        frameNode.layoutSizingHorizontal = "FILL";
      } catch {
        /* parent may not support */
      }
    }
  } else if (parentLayout === "HORIZONTAL") {
    // Cross axis is vertical. Stretch if no explicit vertical sizing.
    const hasExplicitV =
      props.layoutSizingVertical === "FILL" ||
      props.layoutSizingVertical === "FIXED" ||
      props.layoutSizingVertical === "HUG" ||
      (props.layoutSizingVertical === undefined && props.height !== undefined);
    if (!hasExplicitV) {
      try {
        frameNode.layoutSizingVertical = "FILL";
      } catch {
        /* parent may not support */
      }
    }
  }
}

/**
 * Fallback for FILL sizing when the parent has no auto-layout (layoutMode: NONE).
 * Manually resize the child to match the parent's content area.
 */
function applyFillFallbackInNonAutoLayout(
  node: SceneNode,
  parentFrame: FrameNode,
  props: Record<string, unknown>,
): void {
  if (!("resize" in node)) return;
  const resizable = node as SceneNode & {
    resize(w: number, h: number): void;
    width: number;
    height: number;
  };

  if (props.layoutSizingHorizontal === "FILL") {
    const contentWidth =
      parentFrame.width -
      (parentFrame.paddingLeft ?? 0) -
      (parentFrame.paddingRight ?? 0);
    if (contentWidth > 0) {
      resizable.resize(contentWidth, resizable.height);
    }
  }
  if (props.layoutSizingVertical === "FILL") {
    const contentHeight =
      parentFrame.height -
      (parentFrame.paddingTop ?? 0) -
      (parentFrame.paddingBottom ?? 0);
    if (contentHeight > 0) {
      resizable.resize(resizable.width, contentHeight);
    }
  }
}

/** Gap in pixels between auto-positioned top-level frames. */
const FRAME_GAP = 100;

/**
 * Position a newly created top-level node to the right of the rightmost
 * existing sibling on the current page, keeping a consistent gap.
 *
 * It scans all direct children of the page (excluding the node itself),
 * finds the one whose right edge (x + width) is furthest to the right,
 * and places the new node at that right edge + FRAME_GAP, aligned to
 * the same top (y) as the rightmost node.
 *
 * If the page is empty (no other children), the node stays at (0, 0).
 */
function positionAvoidingCollisions(node: SceneNode): void {
  const siblings = figma.currentPage.children.filter(
    (child) => child.id !== node.id,
  );

  if (siblings.length === 0) {
    // Empty page — place at origin
    node.x = 0;
    node.y = 0;
    return;
  }

  // Compute the bounding box of all existing siblings
  let minX = Infinity;
  let minY = Infinity;
  let maxRight = -Infinity;
  let maxBottom = -Infinity;

  for (const sibling of siblings) {
    const sx = sibling.x;
    const sy = sibling.y;
    const sw = "width" in sibling ? (sibling as FrameNode).width : 0;
    const sh = "height" in sibling ? (sibling as FrameNode).height : 0;
    if (sx < minX) minX = sx;
    if (sy < minY) minY = sy;
    if (sx + sw > maxRight) maxRight = sx + sw;
    if (sy + sh > maxBottom) maxBottom = sy + sh;
  }

  const nodeW = "width" in node ? (node as FrameNode).width : 0;

  // Strategy: place to the right of the bounding box, aligned to the top.
  // If the resulting position would be excessively wide (> 5 screens-worth),
  // place below instead to keep frames in a manageable area.
  const rightX = maxRight + FRAME_GAP;
  const belowY = maxBottom + FRAME_GAP;
  const boundingWidth = maxRight - minX;

  if (boundingWidth + FRAME_GAP + nodeW > 15000) {
    // Page is already very wide — place below existing content instead
    node.x = minX;
    node.y = belowY;
  } else {
    // Place to the right, aligned to the top of the bounding box
    node.x = rightX;
    node.y = minY;
  }
}

/**
 * Load the default font. Try Inter first, fall back to Roboto, then Arial.
 */
let defaultFontFamily = "Inter";
let defaultFontLoaded = false;

async function loadDefaultFont(): Promise<void> {
  if (defaultFontLoaded) return;

  const fontsToTry = ["Inter", "Roboto", "Arial", "Helvetica"];
  for (const family of fontsToTry) {
    try {
      await figma.loadFontAsync({ family, style: "Regular" });
      await figma.loadFontAsync({ family, style: "Bold" });
      defaultFontFamily = family;
      defaultFontLoaded = true;
      return;
    } catch {
      continue;
    }
  }
  // Last resort: try loading whatever is available
  const availableFonts = await figma.listAvailableFontsAsync();
  if (availableFonts.length > 0) {
    const font = availableFonts[0].fontName;
    await figma.loadFontAsync(font);
    defaultFontFamily = font.family;
    defaultFontLoaded = true;
  }
}

/**
 * Load a specific font style, falling back to Regular if not available.
 * Caches already-loaded styles to avoid redundant async roundtrips.
 */
const loadedFontStyles = new Set<string>();

async function loadFontStyle(style: string): Promise<string> {
  const key = `${defaultFontFamily}::${style}`;
  if (loadedFontStyles.has(key)) return style;

  try {
    await figma.loadFontAsync({ family: defaultFontFamily, style });
    loadedFontStyles.add(key);
    return style;
  } catch {
    const fallbackKey = `${defaultFontFamily}::Regular`;
    if (!loadedFontStyles.has(fallbackKey)) {
      try {
        await figma.loadFontAsync({
          family: defaultFontFamily,
          style: "Regular",
        });
        loadedFontStyles.add(fallbackKey);
      } catch {
        // nothing we can do
      }
    }
    return "Regular";
  }
}

/**
 * Recursively create a Figma node from a descriptor.
 */
async function createNode(descriptor: FigmaNodeDescriptor): Promise<SceneNode> {
  switch (descriptor.type) {
    case "TEXT":
      return await createTextNode(descriptor);
    case "RECTANGLE":
      return createRectangleNode(descriptor);
    case "ELLIPSE":
      return createEllipseNode(descriptor);
    case "LINE":
      return createLineNode(descriptor);
    case "STAR":
      return createStarNode(descriptor);
    case "POLYGON":
      return createPolygonNode(descriptor);
    case "VECTOR":
      return createVectorNode(descriptor);
    case "COMPONENT":
      return await createComponentNode(descriptor);
    case "INSTANCE":
      return await createInstanceNode(descriptor);
    case "FRAME":
    default:
      return await createFrameNode(descriptor);
  }
}

/**
 * Create a TEXT node.
 */
async function createTextNode(
  descriptor: FigmaNodeDescriptor,
): Promise<TextNode> {
  const props = descriptor.properties;
  const textNode = figma.createText();

  // Set font
  const requestedStyle = (props.fontStyle as string) ?? "Regular";
  const actualStyle = await loadFontStyle(requestedStyle);
  textNode.fontName = { family: defaultFontFamily, style: actualStyle };

  // Set text content
  textNode.characters = (props.characters as string) ?? "";

  // Set font size
  if (props.fontSize) {
    textNode.fontSize = props.fontSize as number;
  }

  // Set text alignment
  if (props.textAlignHorizontal) {
    textNode.textAlignHorizontal = props.textAlignHorizontal as
      | "LEFT"
      | "CENTER"
      | "RIGHT"
      | "JUSTIFIED";
  }
  if (props.textAlignVertical) {
    textNode.textAlignVertical = props.textAlignVertical as
      | "TOP"
      | "CENTER"
      | "BOTTOM";
  }

  // Set text fills (color)
  if (props.fills && Array.isArray(props.fills) && props.fills.length > 0) {
    textNode.fills = convertFills(
      props.fills as Array<Record<string, unknown>>,
    );
  } else if (
    props.textFills &&
    Array.isArray(props.textFills) &&
    props.textFills.length > 0
  ) {
    textNode.fills = convertFills(
      props.textFills as Array<Record<string, unknown>>,
    );
  }

  // Bind color variable for text fills
  if (props.varTextFill) {
    bindColorVariableToNode(textNode, props.varTextFill as string, "fills");
  } else if (props.varFill) {
    bindColorVariableToNode(textNode, props.varFill as string, "fills");
  }

  // Set opacity
  if (props.opacity !== undefined) {
    textNode.opacity = props.opacity as number;
  }

  // Set line height
  if (props.lineHeightPx) {
    textNode.lineHeight = {
      value: props.lineHeightPx as number,
      unit: "PIXELS",
    };
  } else if (props.lineHeightPercent) {
    textNode.lineHeight = {
      value: props.lineHeightPercent as number,
      unit: "PERCENT",
    };
  }

  // Set letter spacing
  if (props.letterSpacing !== undefined) {
    textNode.letterSpacing = {
      value: props.letterSpacing as number,
      unit: "PIXELS",
    };
  }

  // Set text truncation
  if (props.textTruncation === "ENDING") {
    textNode.textTruncation = "ENDING";
    if (props.maxLines) {
      textNode.maxLines = props.maxLines as number;
    }
  }

  // Set text decoration
  if (props.textDecoration) {
    textNode.textDecoration = props.textDecoration as
      | "NONE"
      | "UNDERLINE"
      | "STRIKETHROUGH";
  }

  // Set text case
  if (props.textCase) {
    textNode.textCase = props.textCase as
      | "ORIGINAL"
      | "UPPER"
      | "LOWER"
      | "TITLE"
      | "SMALL_CAPS"
      | "SMALL_CAPS_ELEVATED";
  }

  // Auto-resize text
  textNode.textAutoResize = "WIDTH_AND_HEIGHT";

  textNode.name = descriptor.name;

  return textNode;
}

/**
 * Create a FRAME node with auto-layout and children.
 */
async function createFrameNode(
  descriptor: FigmaNodeDescriptor,
): Promise<FrameNode> {
  const props = descriptor.properties;
  const frame = figma.createFrame();

  frame.name = descriptor.name;

  // Set fills (background)
  if (props.fills && Array.isArray(props.fills) && props.fills.length > 0) {
    frame.fills = convertFills(props.fills as Array<Record<string, unknown>>);
  } else {
    // Transparent background by default for layout frames
    frame.fills = [];
  }

  // Bind color variable for frame fills
  if (props.varFill) {
    bindColorVariableToNode(frame, props.varFill as string, "fills");
  }

  // Set corner radius
  if (props.cornerRadius !== undefined) {
    frame.cornerRadius = props.cornerRadius as number;
  }
  // Per-corner radius overrides (applied after cornerRadius so they take precedence)
  if (
    props.topLeftRadius !== undefined ||
    props.topRightRadius !== undefined ||
    props.bottomLeftRadius !== undefined ||
    props.bottomRightRadius !== undefined
  ) {
    frame.topLeftRadius = (props.topLeftRadius ??
      props.cornerRadius ??
      0) as number;
    frame.topRightRadius = (props.topRightRadius ??
      props.cornerRadius ??
      0) as number;
    frame.bottomLeftRadius = (props.bottomLeftRadius ??
      props.cornerRadius ??
      0) as number;
    frame.bottomRightRadius = (props.bottomRightRadius ??
      props.cornerRadius ??
      0) as number;
  }

  // Set opacity
  if (props.opacity !== undefined) {
    frame.opacity = props.opacity as number;
  }

  // Set clipping
  if (props.clipsContent !== undefined) {
    frame.clipsContent = props.clipsContent as boolean;
  }

  // Set visibility
  if (props.visible !== undefined) {
    frame.visible = props.visible as boolean;
  }

  // Set strokes (borders)
  if (
    props.strokes &&
    Array.isArray(props.strokes) &&
    props.strokes.length > 0
  ) {
    frame.strokes = props.strokes as Paint[];
  }

  // Bind color variable for frame strokes
  if (props.varStroke) {
    bindColorVariableToNode(frame, props.varStroke as string, "strokes");
  }

  if (props.strokeWeight !== undefined) {
    frame.strokeWeight = props.strokeWeight as number;
  }
  if (props.strokeAlign) {
    frame.strokeAlign = props.strokeAlign as "INSIDE" | "OUTSIDE" | "CENTER";
  }
  if (props.dashPattern && Array.isArray(props.dashPattern)) {
    frame.dashPattern = props.dashPattern as number[];
  }
  // Per-side stroke weights
  if (props.strokeTopWeight !== undefined) {
    frame.strokeTopWeight = props.strokeTopWeight as number;
  }
  if (props.strokeRightWeight !== undefined) {
    frame.strokeRightWeight = props.strokeRightWeight as number;
  }
  if (props.strokeBottomWeight !== undefined) {
    frame.strokeBottomWeight = props.strokeBottomWeight as number;
  }
  if (props.strokeLeftWeight !== undefined) {
    frame.strokeLeftWeight = props.strokeLeftWeight as number;
  }

  // Set effects (shadows, blurs)
  if (
    props.effects &&
    Array.isArray(props.effects) &&
    props.effects.length > 0
  ) {
    frame.effects = (props.effects as Array<Record<string, unknown>>).map(
      (e) => {
        const type = e.type as
          | "DROP_SHADOW"
          | "INNER_SHADOW"
          | "LAYER_BLUR"
          | "BACKGROUND_BLUR";
        if (type === "LAYER_BLUR" || type === "BACKGROUND_BLUR") {
          return {
            type,
            radius: e.radius as number,
            visible: e.visible as boolean,
          } as Effect;
        }
        return {
          type,
          color: e.color as RGBA,
          offset: e.offset as Vector,
          radius: e.radius as number,
          spread: (e.spread as number) ?? 0,
          visible: e.visible as boolean,
          blendMode: "NORMAL" as BlendMode,
        } as Effect;
      },
    );
  }

  // Set auto-layout mode
  const layoutMode = (props.layoutMode as string) ?? "NONE";
  if (layoutMode !== "NONE") {
    frame.layoutMode = layoutMode as "HORIZONTAL" | "VERTICAL";

    // Set sizing
    frame.primaryAxisSizingMode = "AUTO";
    frame.counterAxisSizingMode = "AUTO";
  }

  // Set padding
  if (props.paddingTop !== undefined)
    frame.paddingTop = props.paddingTop as number;
  if (props.paddingRight !== undefined)
    frame.paddingRight = props.paddingRight as number;
  if (props.paddingBottom !== undefined)
    frame.paddingBottom = props.paddingBottom as number;
  if (props.paddingLeft !== undefined)
    frame.paddingLeft = props.paddingLeft as number;

  // Set item spacing
  if (props.itemSpacing !== undefined) {
    frame.itemSpacing = props.itemSpacing as number;
  }
  if (props.counterAxisSpacing !== undefined) {
    frame.counterAxisSpacing = props.counterAxisSpacing as number;
  }

  // Set alignment
  if (props.primaryAxisAlignItems) {
    frame.primaryAxisAlignItems = props.primaryAxisAlignItems as
      | "MIN"
      | "CENTER"
      | "MAX"
      | "SPACE_BETWEEN";
  }
  if (props.counterAxisAlignItems) {
    frame.counterAxisAlignItems = props.counterAxisAlignItems as
      | "MIN"
      | "CENTER"
      | "MAX";
  }

  // Set layout wrap
  if (props.layoutWrap) {
    frame.layoutWrap = props.layoutWrap as "NO_WRAP" | "WRAP";
  }

  // Set fixed dimensions when specified (not FILL or HUG sizing)
  const hasFixedWidth =
    props.width !== undefined &&
    props.layoutSizingHorizontal !== "FILL" &&
    props.layoutSizingHorizontal !== "HUG";
  const hasFixedHeight =
    props.height !== undefined &&
    props.layoutSizingVertical !== "FILL" &&
    props.layoutSizingVertical !== "HUG";

  if (hasFixedWidth || hasFixedHeight) {
    const w = hasFixedWidth ? (props.width as number) : frame.width;
    const h = hasFixedHeight ? (props.height as number) : frame.height;
    frame.resize(w, h);
  }

  // Update auto-layout axis sizing modes for fixed dimensions or FILL sizing.
  // For HORIZONTAL layout: primary axis = horizontal, counter axis = vertical.
  // For VERTICAL layout: primary axis = vertical, counter axis = horizontal.
  // FILL sizing (w-full / h-full) means the frame gets its size from the parent,
  // so the axis must be "FIXED" for alignment (justify-center, etc.) to work.
  if (layoutMode !== "NONE") {
    if (layoutMode === "HORIZONTAL") {
      if (hasFixedWidth || props.layoutSizingHorizontal === "FILL")
        frame.primaryAxisSizingMode = "FIXED";
      if (hasFixedHeight || props.layoutSizingVertical === "FILL")
        frame.counterAxisSizingMode = "FIXED";
    } else if (layoutMode === "VERTICAL") {
      if (hasFixedHeight || props.layoutSizingVertical === "FILL")
        frame.primaryAxisSizingMode = "FIXED";
      if (hasFixedWidth || props.layoutSizingHorizontal === "FILL")
        frame.counterAxisSizingMode = "FIXED";
    }
  }

  // Set min/max constraints
  if (props.minWidth !== undefined) {
    frame.minWidth = props.minWidth as number;
  }
  if (props.minHeight !== undefined) {
    frame.minHeight = props.minHeight as number;
  }
  if (props.maxWidth !== undefined) {
    frame.maxWidth = props.maxWidth as number;
  }
  if (props.maxHeight !== undefined) {
    frame.maxHeight = props.maxHeight as number;
  }

  // Handle grid simulation
  const gridColumns = props.gridColumns as number | undefined;

  // Create children
  if (descriptor.children && descriptor.children.length > 0) {
    if (gridColumns && gridColumns > 0) {
      // Grid simulation: group children into rows of N
      await createGridChildren(frame, descriptor.children, gridColumns, props);
    } else {
      // Normal children
      for (const childDesc of descriptor.children) {
        const childNode = await createNode(childDesc);
        frame.appendChild(childNode);

        // Apply layout sizing to children
        applyChildLayoutSizing(childNode, childDesc.properties);
      }
    }
  }

  // Store aspect ratio for deferred resolution (needs actual width from layout)
  if (props.aspectRatio !== undefined) {
    try {
      frame.setPluginData("__aspectRatio", String(props.aspectRatio));
    } catch {
      // setPluginData may not be available
    }
  }

  // Apply layout sizing to this frame (after children are added)
  // This is handled by the parent when this frame is appended

  return frame;
}

/**
 * Apply common shape properties (fills, strokes, size, opacity, corner radius) to any shape node.
 */
function applyCommonShapeProps(
  node: SceneNode &
    MinimalFillsMixin &
    MinimalStrokesMixin &
    BlendMixin &
    DimensionAndPositionMixin,
  descriptor: FigmaNodeDescriptor,
): void {
  const props = descriptor.properties;
  node.name = descriptor.name;

  // Size
  const w = (props.width as number) ?? 100;
  const h = (props.height as number) ?? 100;
  if ("resize" in node) {
    (node as FrameNode).resize(w, h);
  }

  // Fills
  if (props.fills && Array.isArray(props.fills) && props.fills.length > 0) {
    node.fills = convertFills(props.fills as Array<Record<string, unknown>>);
  }

  // Bind color variable for shape fills
  if (props.varFill) {
    bindColorVariableToNode(node, props.varFill as string, "fills");
  }

  // Strokes
  if (
    props.strokes &&
    Array.isArray(props.strokes) &&
    props.strokes.length > 0
  ) {
    node.strokes = props.strokes as Paint[];
  }

  // Bind color variable for shape strokes
  if (props.varStroke) {
    bindColorVariableToNode(node, props.varStroke as string, "strokes");
  }

  if (props.strokeWeight !== undefined) {
    node.strokeWeight = props.strokeWeight as number;
  }
  if (props.strokeAlign) {
    node.strokeAlign = props.strokeAlign as "INSIDE" | "OUTSIDE" | "CENTER";
  }
  if (props.dashPattern && Array.isArray(props.dashPattern)) {
    node.dashPattern = props.dashPattern as number[];
  }

  // Opacity
  if (props.opacity !== undefined) {
    node.opacity = props.opacity as number;
  }

  // Corner radius (for shapes that support it)
  if (props.cornerRadius !== undefined && "cornerRadius" in node) {
    (node as RectangleNode).cornerRadius = props.cornerRadius as number;
  }
  // Per-corner radius overrides
  if (
    (props.topLeftRadius !== undefined ||
      props.topRightRadius !== undefined ||
      props.bottomLeftRadius !== undefined ||
      props.bottomRightRadius !== undefined) &&
    "topLeftRadius" in node
  ) {
    (node as RectangleNode).topLeftRadius = (props.topLeftRadius ??
      props.cornerRadius ??
      0) as number;
    (node as RectangleNode).topRightRadius = (props.topRightRadius ??
      props.cornerRadius ??
      0) as number;
    (node as RectangleNode).bottomLeftRadius = (props.bottomLeftRadius ??
      props.cornerRadius ??
      0) as number;
    (node as RectangleNode).bottomRightRadius = (props.bottomRightRadius ??
      props.cornerRadius ??
      0) as number;
  }

  // Effects (shadows, blurs) — critical for blur-* and shadow-* on shapes
  if (
    props.effects &&
    Array.isArray(props.effects) &&
    props.effects.length > 0 &&
    "effects" in node
  ) {
    (node as FrameNode).effects = (
      props.effects as Array<Record<string, unknown>>
    ).map((e) => {
      const type = e.type as
        | "DROP_SHADOW"
        | "INNER_SHADOW"
        | "LAYER_BLUR"
        | "BACKGROUND_BLUR";
      if (type === "LAYER_BLUR" || type === "BACKGROUND_BLUR") {
        return {
          type,
          radius: e.radius as number,
          visible: e.visible as boolean,
        } as Effect;
      }
      return {
        type,
        color: e.color as RGBA,
        offset: e.offset as Vector,
        radius: e.radius as number,
        spread: (e.spread as number) ?? 0,
        visible: e.visible as boolean,
        blendMode: "NORMAL" as BlendMode,
      } as Effect;
    });
  }
}

/**
 * Create a RECTANGLE node.
 */
function createRectangleNode(descriptor: FigmaNodeDescriptor): RectangleNode {
  const rect = figma.createRectangle();
  applyCommonShapeProps(rect, descriptor);
  return rect;
}

/**
 * Create an ELLIPSE node. Supports arc properties.
 */
function createEllipseNode(descriptor: FigmaNodeDescriptor): EllipseNode {
  const ellipse = figma.createEllipse();
  applyCommonShapeProps(ellipse, descriptor);

  const props = descriptor.properties;
  const arcStart = props.arcStartingAngle as number | undefined;
  const arcEnd = props.arcEndingAngle as number | undefined;
  const arcInner = props.arcInnerRadius as number | undefined;

  if (
    arcStart !== undefined ||
    arcEnd !== undefined ||
    arcInner !== undefined
  ) {
    ellipse.arcData = {
      startingAngle: arcStart ?? 0,
      endingAngle: arcEnd ?? 2 * Math.PI,
      innerRadius: arcInner ?? 0,
    };
  }

  return ellipse;
}

/**
 * Create a LINE node.
 */
function createLineNode(descriptor: FigmaNodeDescriptor): LineNode {
  const line = figma.createLine();
  line.name = descriptor.name;

  const props = descriptor.properties;
  const w = (props.width as number) ?? 100;
  line.resize(w, 0);

  // Strokes default to black if not specified
  if (
    props.strokes &&
    Array.isArray(props.strokes) &&
    props.strokes.length > 0
  ) {
    line.strokes = props.strokes as Paint[];
  } else if (
    props.fills &&
    Array.isArray(props.fills) &&
    props.fills.length > 0
  ) {
    // Use fills as stroke color for lines
    line.strokes = props.fills as Paint[];
  }

  if (props.strokeWeight !== undefined) {
    line.strokeWeight = props.strokeWeight as number;
  }
  if (props.opacity !== undefined) {
    line.opacity = props.opacity as number;
  }

  return line;
}

/**
 * Create a STAR node.
 */
function createStarNode(descriptor: FigmaNodeDescriptor): StarNode {
  const star = figma.createStar();
  applyCommonShapeProps(star, descriptor);

  const props = descriptor.properties;
  if (props.pointCount !== undefined) {
    star.pointCount = props.pointCount as number;
  }
  if (props.innerRadius !== undefined) {
    star.innerRadius = props.innerRadius as number;
  }

  return star;
}

/**
 * Create a POLYGON node.
 */
function createPolygonNode(descriptor: FigmaNodeDescriptor): PolygonNode {
  const polygon = figma.createPolygon();
  applyCommonShapeProps(polygon, descriptor);

  const props = descriptor.properties;
  if (props.pointCount !== undefined) {
    polygon.pointCount = props.pointCount as number;
  }

  return polygon;
}

/**
 * Create a VECTOR node. If svgString is provided, uses figma.createNodeFromSvg()
 * for accurate SVG rendering. Otherwise falls back to a basic vector with vectorPaths.
 */
function createVectorNode(descriptor: FigmaNodeDescriptor): SceneNode {
  const props = descriptor.properties;

  // If full SVG markup is available, use Figma's native SVG parser
  if (props.svgString && typeof props.svgString === "string") {
    try {
      const svgFrame = figma.createNodeFromSvg(props.svgString as string);
      svgFrame.name = descriptor.name;
      // Resize to match the intended dimensions
      const w = (props.width as number) ?? 24;
      const h = (props.height as number) ?? 24;
      svgFrame.resize(w, h);
      // Apply opacity if specified
      if (props.opacity !== undefined) {
        svgFrame.opacity = props.opacity as number;
      }
      return svgFrame;
    } catch {
      // Fall through to basic vector creation on error
    }
  }

  const vector = figma.createVector();
  applyCommonShapeProps(vector, descriptor);

  if (props.vectorPaths && typeof props.vectorPaths === "string") {
    try {
      vector.vectorPaths = [
        {
          windingRule: "NONZERO",
          data: props.vectorPaths as string,
        },
      ];
    } catch {
      // If path data is invalid, leave vector empty
    }
  }

  return vector;
}

/**
 * Create a COMPONENT node (like a frame but registered as a reusable component).
 */
async function createComponentNode(
  descriptor: FigmaNodeDescriptor,
): Promise<ComponentNode> {
  const component = figma.createComponent();
  const props = descriptor.properties;

  component.name = descriptor.name;

  // Fills
  if (props.fills && Array.isArray(props.fills) && props.fills.length > 0) {
    component.fills = convertFills(
      props.fills as Array<Record<string, unknown>>,
    );
  } else {
    component.fills = [];
  }

  // Corner radius
  if (props.cornerRadius !== undefined) {
    component.cornerRadius = props.cornerRadius as number;
  }
  // Per-corner radius overrides
  if (
    props.topLeftRadius !== undefined ||
    props.topRightRadius !== undefined ||
    props.bottomLeftRadius !== undefined ||
    props.bottomRightRadius !== undefined
  ) {
    component.topLeftRadius = (props.topLeftRadius ??
      props.cornerRadius ??
      0) as number;
    component.topRightRadius = (props.topRightRadius ??
      props.cornerRadius ??
      0) as number;
    component.bottomLeftRadius = (props.bottomLeftRadius ??
      props.cornerRadius ??
      0) as number;
    component.bottomRightRadius = (props.bottomRightRadius ??
      props.cornerRadius ??
      0) as number;
  }

  // Opacity
  if (props.opacity !== undefined) {
    component.opacity = props.opacity as number;
  }

  // Strokes
  if (
    props.strokes &&
    Array.isArray(props.strokes) &&
    props.strokes.length > 0
  ) {
    component.strokes = props.strokes as Paint[];
  }
  if (props.strokeWeight !== undefined) {
    component.strokeWeight = props.strokeWeight as number;
  }
  if (props.strokeAlign) {
    component.strokeAlign = props.strokeAlign as
      | "INSIDE"
      | "OUTSIDE"
      | "CENTER";
  }
  if (props.dashPattern && Array.isArray(props.dashPattern)) {
    component.dashPattern = props.dashPattern as number[];
  }

  // Effects
  if (
    props.effects &&
    Array.isArray(props.effects) &&
    props.effects.length > 0
  ) {
    component.effects = (props.effects as Array<Record<string, unknown>>).map(
      (e) => {
        const type = e.type as
          | "DROP_SHADOW"
          | "INNER_SHADOW"
          | "LAYER_BLUR"
          | "BACKGROUND_BLUR";
        if (type === "LAYER_BLUR" || type === "BACKGROUND_BLUR") {
          return {
            type,
            radius: e.radius as number,
            visible: e.visible as boolean,
          } as Effect;
        }
        return {
          type,
          color: e.color as RGBA,
          offset: e.offset as Vector,
          radius: e.radius as number,
          spread: (e.spread as number) ?? 0,
          visible: e.visible as boolean,
          blendMode: "NORMAL" as BlendMode,
        } as Effect;
      },
    );
  }

  // Clipping
  if (props.clipsContent !== undefined) {
    component.clipsContent = props.clipsContent as boolean;
  }

  // Auto-layout
  const layoutMode = (props.layoutMode as string) ?? "NONE";
  if (layoutMode !== "NONE") {
    component.layoutMode = layoutMode as "HORIZONTAL" | "VERTICAL";
    component.primaryAxisSizingMode = "AUTO";
    component.counterAxisSizingMode = "AUTO";
  }

  // Padding
  if (props.paddingTop !== undefined)
    component.paddingTop = props.paddingTop as number;
  if (props.paddingRight !== undefined)
    component.paddingRight = props.paddingRight as number;
  if (props.paddingBottom !== undefined)
    component.paddingBottom = props.paddingBottom as number;
  if (props.paddingLeft !== undefined)
    component.paddingLeft = props.paddingLeft as number;

  // Spacing
  if (props.itemSpacing !== undefined)
    component.itemSpacing = props.itemSpacing as number;

  // Alignment
  if (props.primaryAxisAlignItems) {
    component.primaryAxisAlignItems = props.primaryAxisAlignItems as
      | "MIN"
      | "CENTER"
      | "MAX"
      | "SPACE_BETWEEN";
  }
  if (props.counterAxisAlignItems) {
    component.counterAxisAlignItems = props.counterAxisAlignItems as
      | "MIN"
      | "CENTER"
      | "MAX";
  }

  // Fixed dimensions
  const hasFixedWidth =
    props.width !== undefined &&
    props.layoutSizingHorizontal !== "FILL" &&
    props.layoutSizingHorizontal !== "HUG";
  const hasFixedHeight =
    props.height !== undefined &&
    props.layoutSizingVertical !== "FILL" &&
    props.layoutSizingVertical !== "HUG";

  if (hasFixedWidth || hasFixedHeight) {
    const w = hasFixedWidth ? (props.width as number) : component.width;
    const h = hasFixedHeight ? (props.height as number) : component.height;
    component.resize(w, h);
  }

  // Update auto-layout axis sizing modes for fixed dimensions
  const compLayoutMode = (props.layoutMode as string) ?? "NONE";
  if (compLayoutMode !== "NONE") {
    if (compLayoutMode === "HORIZONTAL") {
      if (hasFixedWidth) component.primaryAxisSizingMode = "FIXED";
      if (hasFixedHeight) component.counterAxisSizingMode = "FIXED";
    } else if (compLayoutMode === "VERTICAL") {
      if (hasFixedHeight) component.primaryAxisSizingMode = "FIXED";
      if (hasFixedWidth) component.counterAxisSizingMode = "FIXED";
    }
  }

  // Children
  if (descriptor.children && descriptor.children.length > 0) {
    for (const childDesc of descriptor.children) {
      const childNode = await createNode(childDesc);
      component.appendChild(childNode);
      applyChildLayoutSizing(childNode, childDesc.properties);
    }
  }

  return component;
}

/**
 * Create an INSTANCE node from a component key.
 */
async function createInstanceNode(
  descriptor: FigmaNodeDescriptor,
): Promise<SceneNode> {
  const props = descriptor.properties;
  const componentKey = props.componentKey as string | undefined;

  if (componentKey) {
    try {
      const component = await figma.importComponentByKeyAsync(componentKey);
      const instance = component.createInstance();
      instance.name = descriptor.name;

      // Size overrides
      if (props.width !== undefined || props.height !== undefined) {
        instance.resize(
          (props.width as number) ?? instance.width,
          (props.height as number) ?? instance.height,
        );
      }

      if (props.opacity !== undefined) {
        instance.opacity = props.opacity as number;
      }

      return instance;
    } catch {
      // Fall back to a placeholder frame if component import fails
      const fallback = figma.createFrame();
      fallback.name = `${descriptor.name} (instance not found)`;
      fallback.resize(
        (props.width as number) ?? 100,
        (props.height as number) ?? 100,
      );
      fallback.fills = [{ type: "SOLID", color: { r: 0.9, g: 0.9, b: 0.9 } }];
      return fallback;
    }
  }

  // No component key — create a placeholder
  const placeholder = figma.createFrame();
  placeholder.name = `${descriptor.name} (no component key)`;
  placeholder.resize(
    (props.width as number) ?? 100,
    (props.height as number) ?? 100,
  );
  placeholder.fills = [{ type: "SOLID", color: { r: 0.9, g: 0.9, b: 0.9 } }];
  return placeholder;
}

/**
 * Simulate CSS Grid by grouping children into horizontal rows.
 * Supports col-span-N for proportional column sizing.
 */
async function createGridChildren(
  parentFrame: FrameNode,
  children: FigmaNodeDescriptor[],
  columns: number,
  parentProps: Record<string, unknown>,
): Promise<void> {
  // Use counterAxisSpacing for column gaps (grid is VERTICAL, cross axis = horizontal).
  // Falls back to itemSpacing for the common `gap-N` shorthand.
  const columnGap =
    (parentProps.counterAxisSpacing as number) ??
    (parentProps.itemSpacing as number) ??
    0;

  // Group children into rows based on cumulative col-span
  const rows: FigmaNodeDescriptor[][] = [];
  let currentRow: FigmaNodeDescriptor[] = [];
  let currentSpan = 0;

  for (const child of children) {
    const span = (child.properties.gridColumnSpan as number) ?? 1;
    if (currentSpan + span > columns && currentRow.length > 0) {
      rows.push(currentRow);
      currentRow = [];
      currentSpan = 0;
    }
    currentRow.push(child);
    currentSpan += span;
    if (currentSpan >= columns) {
      rows.push(currentRow);
      currentRow = [];
      currentSpan = 0;
    }
  }
  if (currentRow.length > 0) {
    rows.push(currentRow);
  }

  let rowIndex = 0;
  for (const rowChildren of rows) {
    // Create a row frame
    const row = figma.createFrame();
    row.name = `grid-row-${rowIndex++}`;
    row.layoutMode = "HORIZONTAL";
    row.counterAxisSizingMode = "AUTO";
    row.itemSpacing = columnGap;
    row.fills = [];

    // Append the row to the parent FIRST and set FILL so it gets the correct
    // width before children are added. Children with FILL+layoutGrow need
    // the row to already have a valid width to distribute across.
    parentFrame.appendChild(row);
    try {
      row.layoutSizingHorizontal = "FILL";
    } catch {
      // Parent may not support fill sizing
    }

    for (const childDesc of rowChildren) {
      const colSpan = (childDesc.properties.gridColumnSpan as number) ?? 1;
      const childNode = await createNode(childDesc);
      row.appendChild(childNode);

      // The parser's stretch logic sets layoutAlign:"STRETCH" assuming the grid
      // (VERTICAL) is the direct parent. But the actual parent is this HORIZONTAL
      // row frame. Passing STRETCH through would cause applyChildLayoutSizing to
      // incorrectly set layoutSizingVertical="FILL" (cross axis of HORIZONTAL),
      // which collapses height in a HUG-height row. Strip it and handle sizing
      // manually below.
      const gridChildProps = { ...childDesc.properties };
      delete gridChildProps.layoutAlign;
      applyChildLayoutSizing(childNode, gridChildProps);

      // Make each grid child fill proportionally along the row's horizontal axis.
      // layoutGrow = colSpan gives col-span-2 twice the width of col-span-1.
      if ("layoutSizingHorizontal" in childNode) {
        try {
          (childNode as FrameNode).layoutSizingHorizontal = "FILL";
          (childNode as FrameNode).layoutGrow = colSpan;
        } catch {
          // Node may not support fill sizing
        }
      }
    }
  }
}

/**
 * Apply layout sizing properties to a child node after it's appended to a parent.
 */
function applyChildLayoutSizing(
  node: SceneNode,
  props: Record<string, unknown>,
): void {
  // --- Absolute positioning (works on ALL SceneNode types inside auto-layout) ---
  // Must be checked BEFORE the layoutSizingHorizontal guard so shapes
  // (Ellipse, Rectangle, Star, etc.) can be positioned absolutely.
  if (props.layoutPositioning === "ABSOLUTE" && "layoutPositioning" in node) {
    try {
      (node as SceneNode & { layoutPositioning: string }).layoutPositioning =
        "ABSOLUTE";
      if (props.x !== undefined) node.x = props.x as number;
      if (props.y !== undefined) node.y = props.y as number;

      // Handle right-N / bottom-N offsets relative to parent
      // Must compute AFTER the node has been appended to its parent
      const parent = node.parent;
      if (parent && "width" in parent) {
        const parentFrame = parent as FrameNode;
        const nodeW = "width" in node ? (node as FrameNode).width : 0;
        const nodeH = "height" in node ? (node as FrameNode).height : 0;

        // Handle percentage-based positioning (from fraction classes like top-1/2, left-1/2).
        // xPercent/yPercent store the position as a percentage of the parent dimension.
        // After percentage resolution, any pixel x/y offset (from negative margins folded
        // into x/y by the parser) is applied additively.
        if (props.xPercent !== undefined) {
          const pctX = parentFrame.width * ((props.xPercent as number) / 100);
          node.x = pctX + ((props.x as number) ?? 0);
        }
        if (props.yPercent !== undefined) {
          const pctY = parentFrame.height * ((props.yPercent as number) / 100);
          node.y = pctY + ((props.y as number) ?? 0);
        }

        // Apply CSS translate offsets. translate-x/y moves the element relative
        // to its own dimensions. Combine with percentage-based and pixel positioning.
        // Pixel translate: just add to current position
        if (props.translateX !== undefined) {
          node.x += props.translateX as number;
        }
        if (props.translateY !== undefined) {
          node.y += props.translateY as number;
        }
        // Percentage translate: offset by percentage of own dimensions
        // e.g. -translate-x-1/2 → translateXPercent = -50 → x -= 50% of own width
        if (props.translateXPercent !== undefined) {
          node.x += nodeW * ((props.translateXPercent as number) / 100);
        }
        if (props.translateYPercent !== undefined) {
          node.y += nodeH * ((props.translateYPercent as number) / 100);
        }

        // When BOTH left (x) and right (rightOffset) are set (e.g. inset-0, inset-x-0),
        // the element should stretch between the two edges. Compute the explicit width
        // from parent dimensions minus the two offsets and resize the node.
        if (
          props.x !== undefined &&
          props.rightOffset !== undefined &&
          props.xPercent === undefined
        ) {
          const targetW =
            parentFrame.width -
            (props.x as number) -
            (props.rightOffset as number);
          if (targetW > 0 && "resize" in node) {
            (node as FrameNode).resize(
              targetW,
              "height" in node ? (node as FrameNode).height : nodeH,
            );
          }
        } else if (
          props.rightOffset !== undefined &&
          props.x === undefined &&
          props.xPercent === undefined
        ) {
          node.x = parentFrame.width - nodeW - (props.rightOffset as number);
        }

        // When BOTH top (y) and bottom (bottomOffset) are set (e.g. inset-0, inset-y-0),
        // the element should stretch between the two edges. Compute the explicit height
        // from parent dimensions minus the two offsets and resize the node.
        if (
          props.y !== undefined &&
          props.bottomOffset !== undefined &&
          props.yPercent === undefined
        ) {
          const targetH =
            parentFrame.height -
            (props.y as number) -
            (props.bottomOffset as number);
          if (targetH > 0 && "resize" in node) {
            (node as FrameNode).resize(
              "width" in node ? (node as FrameNode).width : nodeW,
              targetH,
            );
          }
        } else if (
          props.bottomOffset !== undefined &&
          props.y === undefined &&
          props.yPercent === undefined
        ) {
          node.y = parentFrame.height - nodeH - (props.bottomOffset as number);
        }

        // For absolute children with FILL sizing (e.g. w-full on absolute elements),
        // explicitly resize to the parent dimension as a fallback. Figma's FILL sizing
        // may not always work reliably for absolute-positioned children.
        if (
          props.layoutSizingHorizontal === "FILL" &&
          props.x === undefined &&
          props.rightOffset === undefined &&
          "resize" in node
        ) {
          const parentContentW =
            parentFrame.width -
            (parentFrame.paddingLeft ?? 0) -
            (parentFrame.paddingRight ?? 0);
          if (parentContentW > 0) {
            (node as FrameNode).resize(
              parentContentW,
              "height" in node ? (node as FrameNode).height : nodeH,
            );
          }
        }
        if (
          props.layoutSizingVertical === "FILL" &&
          props.y === undefined &&
          props.bottomOffset === undefined &&
          "resize" in node
        ) {
          const parentContentH =
            parentFrame.height -
            (parentFrame.paddingTop ?? 0) -
            (parentFrame.paddingBottom ?? 0);
          if (parentContentH > 0) {
            (node as FrameNode).resize(
              "width" in node ? (node as FrameNode).width : nodeW,
              parentContentH,
            );
          }
        }
      }

      // --- Set Figma constraints for absolute children ---
      // Constraints ensure that when the parent auto-layout frame resizes
      // (e.g. FILL sizing), the absolute child repositions correctly:
      //   left/x  → horizontal: "MIN"  (pin to left edge)
      //   right   → horizontal: "MAX"  (pin to right edge)
      //   both    → horizontal: "STRETCH"
      //   top/y   → vertical:   "MIN"  (pin to top edge)
      //   bottom  → vertical:   "MAX"  (pin to bottom edge)
      //   both    → vertical:   "STRETCH"
      //   xPercent/yPercent (e.g. top-1/2 left-1/2) → CENTER
      if ("constraints" in node) {
        const hasLeft = props.x !== undefined || props.xPercent !== undefined;
        const hasRight = props.rightOffset !== undefined;
        const hasTop = props.y !== undefined || props.yPercent !== undefined;
        const hasBottom = props.bottomOffset !== undefined;
        const hasXPercent = props.xPercent !== undefined;
        const hasYPercent = props.yPercent !== undefined;

        const hConstraint: ConstraintType = hasXPercent
          ? "CENTER"
          : hasLeft && hasRight
            ? "STRETCH"
            : hasRight
              ? "MAX"
              : "MIN";
        const vConstraint: ConstraintType = hasYPercent
          ? "CENTER"
          : hasTop && hasBottom
            ? "STRETCH"
            : hasBottom
              ? "MAX"
              : "MIN";

        (node as FrameNode).constraints = {
          horizontal: hConstraint,
          vertical: vConstraint,
        };
      }

      // Store offsets as plugin data for deferred resolution
      // (parent may not have final dimensions during tree building)
      if (props.rightOffset !== undefined && props.x !== undefined) {
        // Both edges defined (e.g. inset-0) — store both for deferred stretch resolution
        try {
          node.setPluginData("__rightOffset", String(props.rightOffset));
          node.setPluginData("__leftOffset", String(props.x));
        } catch {
          /* non-default nodes may not support plugin data */
        }
      } else if (props.rightOffset !== undefined && props.x === undefined) {
        try {
          node.setPluginData("__rightOffset", String(props.rightOffset));
        } catch {
          /* non-default nodes may not support plugin data */
        }
      }
      if (props.bottomOffset !== undefined && props.y !== undefined) {
        // Both edges defined (e.g. inset-0) — store both for deferred stretch resolution
        try {
          node.setPluginData("__bottomOffset", String(props.bottomOffset));
          node.setPluginData("__topOffset", String(props.y));
        } catch {
          /* non-default nodes may not support plugin data */
        }
      } else if (props.bottomOffset !== undefined && props.y === undefined) {
        try {
          node.setPluginData("__bottomOffset", String(props.bottomOffset));
        } catch {
          /* non-default nodes may not support plugin data */
        }
      }
      // Store percentage positions for deferred resolution
      if (props.xPercent !== undefined) {
        try {
          node.setPluginData("__xPercent", String(props.xPercent));
          // Also store the pixel x offset (from folded negative margins)
          if (props.x !== undefined) {
            node.setPluginData("__xPixelOffset", String(props.x));
          }
        } catch {
          /* non-default nodes may not support plugin data */
        }
      }
      if (props.yPercent !== undefined) {
        try {
          node.setPluginData("__yPercent", String(props.yPercent));
          if (props.y !== undefined) {
            node.setPluginData("__yPixelOffset", String(props.y));
          }
        } catch {
          /* non-default nodes may not support plugin data */
        }
      }
      // Store translate offsets for deferred resolution (need final node dims)
      if (props.translateXPercent !== undefined) {
        try {
          node.setPluginData(
            "__translateXPercent",
            String(props.translateXPercent),
          );
        } catch {
          /* non-default nodes may not support plugin data */
        }
      }
      if (props.translateYPercent !== undefined) {
        try {
          node.setPluginData(
            "__translateYPercent",
            String(props.translateYPercent),
          );
        } catch {
          /* non-default nodes may not support plugin data */
        }
      }
      if (props.translateX !== undefined) {
        try {
          node.setPluginData("__translateX", String(props.translateX));
        } catch {
          /* non-default nodes may not support plugin data */
        }
      }
      if (props.translateY !== undefined) {
        try {
          node.setPluginData("__translateY", String(props.translateY));
        } catch {
          /* non-default nodes may not support plugin data */
        }
      }
      // Store FILL sizing flags for deferred resolution.
      // Absolute children don't participate in Figma auto-layout FILL,
      // so we must explicitly resize them once the parent has final dimensions.
      if (
        props.layoutSizingHorizontal === "FILL" &&
        props.x === undefined &&
        props.rightOffset === undefined
      ) {
        try {
          node.setPluginData("__absoluteFillH", "1");
        } catch {
          /* non-default nodes may not support plugin data */
        }
      }
      if (
        props.layoutSizingVertical === "FILL" &&
        props.y === undefined &&
        props.bottomOffset === undefined
      ) {
        try {
          node.setPluginData("__absoluteFillV", "1");
        } catch {
          /* non-default nodes may not support plugin data */
        }
      }
    } catch {
      // Absolute positioning not supported in this context
    }
  }

  // Handle layoutGrow for non-frame nodes (e.g. LINE) that support it
  if (!("layoutSizingHorizontal" in node)) {
    if (props.layoutGrow !== undefined && "layoutGrow" in node) {
      try {
        (node as any).layoutGrow = props.layoutGrow as number;
      } catch {
        // Not supported
      }
    }
    return;
  }

  const frameNode = node as FrameNode;

  if (props.layoutSizingHorizontal === "FILL") {
    try {
      frameNode.layoutSizingHorizontal = "FILL";
      // For TEXT nodes, switch to height-only auto-resize so text wraps
      // at the parent's width instead of expanding infinitely.
      if (node.type === "TEXT") {
        (node as TextNode).textAutoResize = "HEIGHT";
      }
    } catch {
      // Parent might not support fill sizing
    }
  } else if (props.layoutSizingHorizontal === "HUG") {
    try {
      frameNode.layoutSizingHorizontal = "HUG";
    } catch {
      // Not all nodes support HUG sizing
    }
  }

  if (props.layoutSizingVertical === "FILL") {
    try {
      frameNode.layoutSizingVertical = "FILL";
    } catch {
      // Parent might not support fill sizing
    }
  } else if (props.layoutSizingVertical === "HUG") {
    try {
      frameNode.layoutSizingVertical = "HUG";
    } catch {
      // Not all nodes support HUG sizing
    }
  }

  // Layout align (self alignment within parent's cross axis)
  if (props.layoutAlign && "layoutAlign" in frameNode) {
    try {
      const align = props.layoutAlign as string;
      if (align === "STRETCH") {
        frameNode.layoutAlign = "STRETCH";
        // Also set cross-axis sizing to FILL to ensure stretch takes effect,
        // but respect explicit HUG sizing from the descriptor.
        const parent = frameNode.parent;
        if (parent && "layoutMode" in parent) {
          const parentLayout = (parent as FrameNode).layoutMode;
          if (
            parentLayout === "VERTICAL" &&
            props.layoutSizingHorizontal !== "HUG"
          ) {
            frameNode.layoutSizingHorizontal = "FILL";
          } else if (
            parentLayout === "HORIZONTAL" &&
            props.layoutSizingVertical !== "HUG"
          ) {
            frameNode.layoutSizingVertical = "FILL";
          }
        }
      } else if (align === "MIN" || align === "CENTER" || align === "MAX") {
        frameNode.layoutAlign = align;
      }
    } catch {
      // Not all nodes support layoutAlign
    }
  }

  // Layout grow (flex-grow equivalent)
  // flex-1/flex-grow makes the element fill along the parent's primary axis.
  // We must check the parent's layout direction to set the correct axis.
  if (props.layoutGrow !== undefined && "layoutGrow" in frameNode) {
    try {
      frameNode.layoutGrow = props.layoutGrow as number;
      if ((props.layoutGrow as number) > 0) {
        const parent = frameNode.parent;
        if (parent && "layoutMode" in parent) {
          const parentLayout = (parent as FrameNode).layoutMode;
          if (parentLayout === "VERTICAL") {
            frameNode.layoutSizingVertical = "FILL";
          } else {
            frameNode.layoutSizingHorizontal = "FILL";
          }
        } else {
          // Default to horizontal fill if parent layout unknown
          frameNode.layoutSizingHorizontal = "FILL";
        }
      }
    } catch {
      // Not all nodes support layoutGrow
    }
  }
}
