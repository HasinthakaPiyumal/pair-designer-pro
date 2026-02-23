/// <reference types="@figma/plugin-typings" />

export async function getNodeData(
  params: Record<string, unknown>,
): Promise<unknown> {
  const nodeId = params.nodeId as string;
  if (!nodeId) {
    return { error: "Missing required parameter: nodeId" };
  }

  const node = await figma.getNodeByIdAsync(nodeId);
  if (!node) {
    return { error: `Node not found: ${nodeId}` };
  }

  return serializeNode(node);
}

/**
 * Serialize a Figma node into a comprehensive JSON-compatible object.
 */
function serializeNode(node: BaseNode): Record<string, unknown> {
  const base: Record<string, unknown> = {
    id: node.id,
    name: node.name,
    type: node.type,
  };

  // SceneNode common properties
  if ("visible" in node) base.visible = node.visible;
  if ("locked" in node) base.locked = node.locked;
  if ("opacity" in node) base.opacity = node.opacity;
  if ("blendMode" in node) base.blendMode = node.blendMode;
  if ("x" in node) base.x = node.x;
  if ("y" in node) base.y = node.y;
  if ("width" in node) base.width = node.width;
  if ("height" in node) base.height = node.height;
  if ("rotation" in node) base.rotation = node.rotation;

  // Fills, strokes, effects
  if ("fills" in node) {
    try {
      base.fills = JSON.parse(JSON.stringify(node.fills));
    } catch {
      base.fills = [];
    }
  }
  if ("strokes" in node) {
    try {
      base.strokes = JSON.parse(JSON.stringify(node.strokes));
    } catch {
      base.strokes = [];
    }
  }
  if ("strokeWeight" in node) base.strokeWeight = node.strokeWeight;
  if ("effects" in node) {
    try {
      base.effects = JSON.parse(JSON.stringify(node.effects));
    } catch {
      base.effects = [];
    }
  }

  // Corner radius
  if ("cornerRadius" in node) base.cornerRadius = node.cornerRadius;
  if ("topLeftRadius" in node) {
    base.topLeftRadius = node.topLeftRadius;
    base.topRightRadius = (node as RectangleNode).topRightRadius;
    base.bottomLeftRadius = (node as RectangleNode).bottomLeftRadius;
    base.bottomRightRadius = (node as RectangleNode).bottomRightRadius;
  }

  // Frame/Auto-layout properties
  if ("layoutMode" in node) {
    const frame = node as FrameNode;
    base.layoutMode = frame.layoutMode;
    base.primaryAxisSizingMode = frame.primaryAxisSizingMode;
    base.counterAxisSizingMode = frame.counterAxisSizingMode;
    base.primaryAxisAlignItems = frame.primaryAxisAlignItems;
    base.counterAxisAlignItems = frame.counterAxisAlignItems;
    base.paddingTop = frame.paddingTop;
    base.paddingRight = frame.paddingRight;
    base.paddingBottom = frame.paddingBottom;
    base.paddingLeft = frame.paddingLeft;
    base.itemSpacing = frame.itemSpacing;
    base.clipsContent = frame.clipsContent;
    base.layoutSizingHorizontal = frame.layoutSizingHorizontal;
    base.layoutSizingVertical = frame.layoutSizingVertical;
  }

  // Text properties
  if (node.type === "TEXT") {
    const textNode = node as TextNode;
    base.characters = textNode.characters;
    base.fontSize = textNode.fontSize;
    try {
      base.fontName = JSON.parse(JSON.stringify(textNode.fontName));
    } catch {
      base.fontName = null;
    }
    base.textAlignHorizontal = textNode.textAlignHorizontal;
    base.textAlignVertical = textNode.textAlignVertical;
    base.letterSpacing = textNode.letterSpacing;
    base.lineHeight = textNode.lineHeight;
    base.textAutoResize = textNode.textAutoResize;
  }

  // Component properties
  if (node.type === "COMPONENT" || node.type === "COMPONENT_SET") {
    const comp = node as ComponentNode;
    base.description = comp.description;
    base.key = comp.key;
  }

  // Instance properties
  if (node.type === "INSTANCE") {
    const inst = node as InstanceNode;
    base.mainComponentId = inst.mainComponent?.id;
    base.mainComponentName = inst.mainComponent?.name;
  }

  // Children (shallow — just id, name, type)
  if ("children" in node) {
    const parent = node as FrameNode;
    base.children = parent.children.map((child) => ({
      id: child.id,
      name: child.name,
      type: child.type,
      x: child.x,
      y: child.y,
      width: "width" in child ? child.width : undefined,
      height: "height" in child ? child.height : undefined,
    }));
    base.childCount = parent.children.length;
  }

  return base;
}
