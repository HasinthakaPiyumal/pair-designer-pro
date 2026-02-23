/// <reference types="@figma/plugin-typings" />

export async function cloneNode(
  params: Record<string, unknown>,
): Promise<unknown> {
  const nodeId = params.nodeId as string;
  if (!nodeId) {
    return { success: false, error: "Missing required parameter: nodeId" };
  }

  const node = await figma.getNodeByIdAsync(nodeId);
  if (!node) {
    return { success: false, error: `Node not found: ${nodeId}` };
  }

  if (!("clone" in node)) {
    return {
      success: false,
      error: `Node ${nodeId} (${node.type}) does not support cloning`,
    };
  }

  const clone = (node as SceneNode).clone();

  if (params.name && String(params.name).trim().length > 0) {
    clone.name = String(params.name).trim();
  }

  // Reparent if a different parent is specified
  if (params.parentId) {
    const parent = await figma.getNodeByIdAsync(params.parentId as string);
    if (!parent) {
      return {
        success: false,
        error: `Parent node not found: ${params.parentId}`,
      };
    }
    if (!("appendChild" in parent)) {
      return {
        success: false,
        error: `Parent node ${params.parentId} (${parent.type}) cannot contain children`,
      };
    }
    (parent as FrameNode).appendChild(clone);
  }

  // Reposition if coordinates provided.
  // Skip x/y assignment when the clone is inside an auto-layout parent
  // (Figma ignores manual positioning for auto-layout children).
  const cloneParent = clone.parent;
  const cloneInAutoLayout =
    cloneParent &&
    "layoutMode" in cloneParent &&
    (cloneParent as any).layoutMode !== "NONE" &&
    !(
      "layoutPositioning" in clone &&
      (clone as any).layoutPositioning === "ABSOLUTE"
    );

  if (!cloneInAutoLayout) {
    if (params.x !== undefined) {
      clone.x = params.x as number;
    }
    if (params.y !== undefined) {
      clone.y = params.y as number;
    }
  }

  return {
    success: true,
    originalId: nodeId,
    cloneId: clone.id,
    name: clone.name,
    type: clone.type,
    x: clone.x,
    y: clone.y,
    width: "width" in clone ? clone.width : undefined,
    height: "height" in clone ? clone.height : undefined,
  };
}
