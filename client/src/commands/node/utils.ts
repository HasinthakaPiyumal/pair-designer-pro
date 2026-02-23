/// <reference types="@figma/plugin-typings" />

/* eslint-disable @typescript-eslint/no-explicit-any */

// We intentionally use `as GeometryMixin` / `as RectangleNode` etc. casts
// because SceneNode is a large discriminated union and we guard access with
// `"prop" in node` checks at runtime. The alternative (exhaustive type narrowing)
// would be impractical here.

/**
 * Safely read / write a node property that may or may not exist on the
 * concrete SceneNode subtype. Guarded by the `"prop" in node` check in the
 * caller.
 */
type Mutable = Record<string, unknown>;

/**
 * Apply a set of property updates to a Figma node.
 * Only provided (non-undefined) properties are applied.
 * Returns an object describing what was applied.
 */
export async function applyNodeUpdates(
  node: SceneNode,
  props: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const applied: Record<string, unknown> = {};
  const n = node as unknown as Mutable; // single cast for dynamic property access

  // --- Basic properties ---
  if (props.name !== undefined) {
    node.name = props.name as string;
    applied.name = node.name;
  }

  if (props.visible !== undefined) {
    node.visible = props.visible as boolean;
    applied.visible = node.visible;
  }

  if (props.locked !== undefined) {
    node.locked = props.locked as boolean;
    applied.locked = node.locked;
  }

  if (props.opacity !== undefined && "opacity" in node) {
    n.opacity = props.opacity as number;
    applied.opacity = n.opacity;
  }

  if (props.rotation !== undefined && "rotation" in node) {
    n.rotation = props.rotation as number;
    applied.rotation = n.rotation;
  }

  // --- Position ---
  if (props.x !== undefined) {
    node.x = props.x as number;
    applied.x = node.x;
  }

  if (props.y !== undefined) {
    node.y = props.y as number;
    applied.y = node.y;
  }

  // --- Size (works on all geometry nodes) ---
  if (props.width !== undefined || props.height !== undefined) {
    if ("resize" in node) {
      const resizable = node as SceneNode & {
        resize(w: number, h: number): void;
        width: number;
        height: number;
      };
      const w = (props.width as number) ?? resizable.width;
      const h = (props.height as number) ?? resizable.height;
      resizable.resize(w, h);
      applied.width = resizable.width;
      applied.height = resizable.height;
    }
  }

  // --- Fills ---
  if (props.fills !== undefined && "fills" in node) {
    n.fills = props.fills as Paint[];
    applied.fills = JSON.parse(JSON.stringify(n.fills));
  }

  // --- Strokes ---
  if (props.strokes !== undefined && "strokes" in node) {
    n.strokes = props.strokes as Paint[];
    applied.strokes = JSON.parse(JSON.stringify(n.strokes));
  }

  if (props.strokeWeight !== undefined && "strokeWeight" in node) {
    n.strokeWeight = props.strokeWeight as number;
    applied.strokeWeight = n.strokeWeight;
  }

  // --- Effects ---
  if (props.effects !== undefined && "effects" in node) {
    n.effects = props.effects as Effect[];
    applied.effects = JSON.parse(JSON.stringify(n.effects));
  }

  // --- Corner Radius ---
  if (props.cornerRadius !== undefined && "cornerRadius" in node) {
    n.cornerRadius = props.cornerRadius as number;
    applied.cornerRadius = n.cornerRadius;
  }

  if (props.topLeftRadius !== undefined && "topLeftRadius" in node) {
    const rect = node as RectangleNode;
    rect.topLeftRadius = props.topLeftRadius as number;
    applied.topLeftRadius = rect.topLeftRadius;
  }
  if (props.topRightRadius !== undefined && "topRightRadius" in node) {
    const rect = node as RectangleNode;
    rect.topRightRadius = props.topRightRadius as number;
    applied.topRightRadius = rect.topRightRadius;
  }
  if (props.bottomLeftRadius !== undefined && "bottomLeftRadius" in node) {
    const rect = node as RectangleNode;
    rect.bottomLeftRadius = props.bottomLeftRadius as number;
    applied.bottomLeftRadius = rect.bottomLeftRadius;
  }
  if (props.bottomRightRadius !== undefined && "bottomRightRadius" in node) {
    const rect = node as RectangleNode;
    rect.bottomRightRadius = props.bottomRightRadius as number;
    applied.bottomRightRadius = rect.bottomRightRadius;
  }

  // --- Text properties ---
  if (node.type === "TEXT") {
    const textNode = node as TextNode;

    // Determine font to load
    const fontFamily =
      (props.fontFamily as string) ??
      (textNode.fontName !== figma.mixed
        ? (textNode.fontName as FontName).family
        : "Inter");
    const fontStyle =
      (props.fontStyle as string) ??
      (textNode.fontName !== figma.mixed
        ? (textNode.fontName as FontName).style
        : "Regular");

    // Load font before making any text changes
    if (
      props.characters !== undefined ||
      props.fontSize !== undefined ||
      props.fontFamily !== undefined ||
      props.fontStyle !== undefined ||
      props.textAlignHorizontal !== undefined ||
      props.textAlignVertical !== undefined ||
      props.letterSpacing !== undefined ||
      props.lineHeight !== undefined
    ) {
      await figma.loadFontAsync({ family: fontFamily, style: fontStyle });
    }

    if (props.fontFamily !== undefined || props.fontStyle !== undefined) {
      textNode.fontName = { family: fontFamily, style: fontStyle };
      applied.fontName = { family: fontFamily, style: fontStyle };
    }

    if (props.characters !== undefined) {
      textNode.characters = props.characters as string;
      applied.characters = textNode.characters;
    }

    if (props.fontSize !== undefined) {
      textNode.fontSize = props.fontSize as number;
      applied.fontSize = textNode.fontSize;
    }

    if (props.textAlignHorizontal !== undefined) {
      textNode.textAlignHorizontal = props.textAlignHorizontal as
        | "LEFT"
        | "CENTER"
        | "RIGHT"
        | "JUSTIFIED";
      applied.textAlignHorizontal = textNode.textAlignHorizontal;
    }

    if (props.textAlignVertical !== undefined) {
      textNode.textAlignVertical = props.textAlignVertical as
        | "TOP"
        | "CENTER"
        | "BOTTOM";
      applied.textAlignVertical = textNode.textAlignVertical;
    }

    if (props.letterSpacing !== undefined) {
      textNode.letterSpacing = {
        value: props.letterSpacing as number,
        unit: "PIXELS",
      };
      applied.letterSpacing = textNode.letterSpacing;
    }

    if (props.lineHeight !== undefined) {
      textNode.lineHeight = {
        value: props.lineHeight as number,
        unit: "PIXELS",
      };
      applied.lineHeight = textNode.lineHeight;
    }

    if (props.textAutoResize !== undefined) {
      textNode.textAutoResize = props.textAutoResize as
        | "NONE"
        | "WIDTH_AND_HEIGHT"
        | "HEIGHT"
        | "TRUNCATE";
      applied.textAutoResize = textNode.textAutoResize;
    }
  }

  // --- Frame / Auto-layout properties ---
  if ("layoutMode" in node) {
    const frame = node as FrameNode;

    if (props.layoutMode !== undefined) {
      frame.layoutMode = props.layoutMode as "NONE" | "HORIZONTAL" | "VERTICAL";
      applied.layoutMode = frame.layoutMode;
    }

    if (props.primaryAxisAlignItems !== undefined) {
      frame.primaryAxisAlignItems = props.primaryAxisAlignItems as
        | "MIN"
        | "CENTER"
        | "MAX"
        | "SPACE_BETWEEN";
      applied.primaryAxisAlignItems = frame.primaryAxisAlignItems;
    }

    if (props.counterAxisAlignItems !== undefined) {
      frame.counterAxisAlignItems = props.counterAxisAlignItems as
        | "MIN"
        | "CENTER"
        | "MAX";
      applied.counterAxisAlignItems = frame.counterAxisAlignItems;
    }

    if (props.paddingTop !== undefined) {
      frame.paddingTop = props.paddingTop as number;
      applied.paddingTop = frame.paddingTop;
    }
    if (props.paddingRight !== undefined) {
      frame.paddingRight = props.paddingRight as number;
      applied.paddingRight = frame.paddingRight;
    }
    if (props.paddingBottom !== undefined) {
      frame.paddingBottom = props.paddingBottom as number;
      applied.paddingBottom = frame.paddingBottom;
    }
    if (props.paddingLeft !== undefined) {
      frame.paddingLeft = props.paddingLeft as number;
      applied.paddingLeft = frame.paddingLeft;
    }

    if (props.itemSpacing !== undefined) {
      frame.itemSpacing = props.itemSpacing as number;
      applied.itemSpacing = frame.itemSpacing;
    }

    if (props.clipsContent !== undefined) {
      frame.clipsContent = props.clipsContent as boolean;
      applied.clipsContent = frame.clipsContent;
    }

    if (props.layoutSizingHorizontal !== undefined) {
      frame.layoutSizingHorizontal = props.layoutSizingHorizontal as
        | "FIXED"
        | "HUG"
        | "FILL";
      applied.layoutSizingHorizontal = frame.layoutSizingHorizontal;
    }

    if (props.layoutSizingVertical !== undefined) {
      frame.layoutSizingVertical = props.layoutSizingVertical as
        | "FIXED"
        | "HUG"
        | "FILL";
      applied.layoutSizingVertical = frame.layoutSizingVertical;
    }

    if (props.primaryAxisSizingMode !== undefined) {
      frame.primaryAxisSizingMode = props.primaryAxisSizingMode as
        | "FIXED"
        | "AUTO";
      applied.primaryAxisSizingMode = frame.primaryAxisSizingMode;
    }

    if (props.counterAxisSizingMode !== undefined) {
      frame.counterAxisSizingMode = props.counterAxisSizingMode as
        | "FIXED"
        | "AUTO";
      applied.counterAxisSizingMode = frame.counterAxisSizingMode;
    }
  }

  // --- Blend mode ---
  if (props.blendMode !== undefined && "blendMode" in node) {
    n.blendMode = props.blendMode as BlendMode;
    applied.blendMode = n.blendMode;
  }

  return applied;
}

/**
 * Serialize a Figma node into a lightweight tree-friendly object.
 * Used by get_page_nodes for recursive traversal.
 */
export function serializeNodeShallow(node: BaseNode): Record<string, unknown> {
  const data: Record<string, unknown> = {
    id: node.id,
    name: node.name,
    type: node.type,
  };

  if ("x" in node) data.x = node.x;
  if ("y" in node) data.y = node.y;
  if ("width" in node) data.width = node.width;
  if ("height" in node) data.height = node.height;
  if ("visible" in node) data.visible = node.visible;

  return data;
}

/**
 * Recursively serialize a node tree up to the given depth.
 */
export function serializeNodeTree(
  node: BaseNode,
  depth: number,
): Record<string, unknown> {
  const data = serializeNodeShallow(node);

  if (depth > 0 && "children" in node) {
    const parent = node as ChildrenMixin & BaseNode;
    data.children = parent.children.map((child) =>
      serializeNodeTree(child, depth - 1),
    );
    data.childCount = parent.children.length;
  } else if ("children" in node) {
    const parent = node as ChildrenMixin & BaseNode;
    data.childCount = parent.children.length;
  }

  return data;
}
