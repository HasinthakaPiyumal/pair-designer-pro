/// <reference types="@figma/plugin-typings" />

/**
 * Reorder a node within its current parent or move it to a different parent.
 * Supports bring-to-front, send-to-back, forward/backward by one step, jump to index.
 */
export async function reorderNode(
  params: Record<string, unknown>,
): Promise<unknown> {
  const nodeId = params.nodeId as string;
  if (!nodeId) {
    return { success: false, error: "Missing required parameter: nodeId" };
  }

  const node = await figma.getNodeByIdAsync(nodeId);
  if (!node || !("x" in node)) {
    return {
      success: false,
      error: `Node not found or not a scene node: ${nodeId}`,
    };
  }

  const sceneNode = node as SceneNode;

  try {
    // --- Reparent if parentId is provided ---
    if (params.parentId) {
      const newParent = await figma.getNodeByIdAsync(params.parentId as string);
      if (!newParent) {
        return {
          success: false,
          error: `Parent node not found: ${params.parentId}`,
        };
      }
      if (!("appendChild" in newParent)) {
        return {
          success: false,
          error: `Node ${params.parentId} (${newParent.type}) cannot contain children`,
        };
      }
      (newParent as FrameNode).appendChild(sceneNode);

      // Reposition after reparenting — only when the new parent is NOT auto-layout.
      // Figma ignores x/y for auto-layout children.
      const newParentIsAutoLayout =
        "layoutMode" in newParent && (newParent as any).layoutMode !== "NONE";
      const nodeIsAbsolute =
        "layoutPositioning" in sceneNode &&
        (sceneNode as any).layoutPositioning === "ABSOLUTE";

      if (!newParentIsAutoLayout || nodeIsAbsolute) {
        if (params.x !== undefined) sceneNode.x = params.x as number;
        if (params.y !== undefined) sceneNode.y = params.y as number;
      }
    }

    // --- Reorder within current parent ---
    const action = params.action as string | undefined;
    if (action) {
      const parent = sceneNode.parent;
      if (!parent || !("children" in parent)) {
        return {
          success: false,
          error: "Node has no parent that supports ordering",
        };
      }
      const container = parent as FrameNode;
      const children = container.children;
      const currentIndex = children.findIndex((c) => c.id === sceneNode.id);

      if (currentIndex === -1) {
        return {
          success: false,
          error: "Could not find node in parent children",
        };
      }

      const lastIndex = children.length - 1;

      switch (action) {
        case "front":
          container.insertChild(lastIndex, sceneNode);
          break;

        case "back":
          container.insertChild(0, sceneNode);
          break;

        case "forward": {
          const nextIndex = Math.min(currentIndex + 1, lastIndex);
          container.insertChild(nextIndex, sceneNode);
          break;
        }

        case "backward": {
          const prevIndex = Math.max(currentIndex - 1, 0);
          container.insertChild(prevIndex, sceneNode);
          break;
        }

        case "index": {
          if (params.index === undefined) {
            return {
              success: false,
              error: "action 'index' requires an index parameter",
            };
          }
          const targetIndex = Math.max(
            0,
            Math.min(params.index as number, lastIndex),
          );
          container.insertChild(targetIndex, sceneNode);
          break;
        }

        default:
          return { success: false, error: `Unknown action: ${action}` };
      }
    }

    // Get updated index
    const finalParent = sceneNode.parent;
    let finalIndex = -1;
    if (finalParent && "children" in finalParent) {
      finalIndex = (finalParent as FrameNode).children.findIndex(
        (c) => c.id === sceneNode.id,
      );
    }

    return {
      success: true,
      nodeId: sceneNode.id,
      name: sceneNode.name,
      parentId: finalParent?.id,
      index: finalIndex,
      x: sceneNode.x,
      y: sceneNode.y,
    };
  } catch (err: unknown) {
    return {
      success: false,
      nodeId,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
