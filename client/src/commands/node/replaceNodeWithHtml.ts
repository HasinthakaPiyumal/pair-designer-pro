/// <reference types="@figma/plugin-typings" />

// Re-export the createFromJson internals via a thin wrapper.
// We import createFromJson to reuse its tree-building logic.
import { createFromJson } from "../uiDesign/createFromJson";

interface FigmaNodeDescriptor {
  type: string;
  name: string;
  properties: Record<string, unknown>;
  children?: FigmaNodeDescriptor[];
}

/**
 * Replace an existing Figma node with a freshly built node from a parsed tree.
 *
 * Steps:
 * 1. Look up the target node and record its parent, position, and index.
 * 2. Create the new node using createFromJson (placed on the page first).
 * 3. Move the new node into the same parent at the same index.
 * 4. Position it at the original x/y.
 * 5. Remove the original node.
 */
export async function replaceNodeWithHtml(
  params: Record<string, unknown>,
): Promise<unknown> {
  const nodeId = params.nodeId as string;
  if (!nodeId) {
    return { success: false, error: "Missing required parameter: nodeId" };
  }

  const tree = params.tree as FigmaNodeDescriptor;
  if (!tree) {
    return { success: false, error: "Missing required parameter: tree" };
  }

  // Locate original node
  const originalNode = await figma.getNodeByIdAsync(nodeId);
  if (!originalNode) {
    return { success: false, error: `Node not found: ${nodeId}` };
  }

  if (!("x" in originalNode)) {
    return { success: false, error: `Node ${nodeId} is not a positional node` };
  }

  const sceneOriginal = originalNode as SceneNode;
  const originalX = sceneOriginal.x;
  const originalY = sceneOriginal.y;
  const originalParent = sceneOriginal.parent;

  // Capture layout sizing properties from the original node so the
  // replacement inherits the same sizing behaviour inside auto-layout parents.
  let originalLayoutSizingH: string | undefined;
  let originalLayoutSizingV: string | undefined;
  let originalLayoutAlign: string | undefined;
  let originalLayoutGrow: number | undefined;
  if ("layoutSizingHorizontal" in sceneOriginal) {
    originalLayoutSizingH = (sceneOriginal as any).layoutSizingHorizontal;
  }
  if ("layoutSizingVertical" in sceneOriginal) {
    originalLayoutSizingV = (sceneOriginal as any).layoutSizingVertical;
  }
  if ("layoutAlign" in sceneOriginal) {
    originalLayoutAlign = (sceneOriginal as any).layoutAlign;
  }
  if ("layoutGrow" in sceneOriginal) {
    originalLayoutGrow = (sceneOriginal as any).layoutGrow;
  }

  // Check if original is inside an auto-layout parent
  const parentIsAutoLayout =
    originalParent &&
    "layoutMode" in originalParent &&
    (originalParent as any).layoutMode !== "NONE";

  // Find the original node's index in its parent's children
  let originalIndex = -1;
  if (originalParent && "children" in originalParent) {
    const siblings = (originalParent as FrameNode).children;
    originalIndex = siblings.findIndex((c) => c.id === nodeId);
  }

  try {
    // Build the new node using createFromJson's engine
    const createResult = (await createFromJson({
      tree,
      name: params.name as string | undefined,
    })) as Record<string, unknown>;

    if (createResult.error) {
      return { success: false, error: createResult.error };
    }

    const newNodeId = createResult.nodeId as string;
    const newNode = await figma.getNodeByIdAsync(newNodeId);
    if (!newNode || !("x" in newNode)) {
      return { success: false, error: "Failed to find newly created node" };
    }

    const newScene = newNode as SceneNode;

    // Move the new node into the same parent at the same index
    if (originalParent && "appendChild" in originalParent) {
      const container = originalParent as FrameNode;
      container.appendChild(newScene);

      // Re-insert at the original index (insertBefore the node that was at originalIndex+1)
      if (originalIndex >= 0) {
        const siblings = container.children;
        const targetIndex = Math.min(originalIndex, siblings.length - 1);
        // Figma's children are ordered bottom-to-top in the API, but index 0 = bottom.
        // We want visual z-order consistent so we just accept the appended position if splice isn't straightforward.
        // Use the low-level approach: iterate and find the node that was right after original.
        // After deleting original, the successor is now at originalIndex.
        if (targetIndex < siblings.length - 1) {
          // The newly appended node is last; we need to move it before the node at targetIndex
          const successor = siblings[targetIndex];
          container.insertChild(targetIndex, newScene);
          void successor; // suppress unused warning
        }
      }
    }

    // Restore layout sizing from the original node.
    // In auto-layout parents x/y are controlled by the layout engine,
    // so we restore sizing properties instead of raw coordinates.
    if (parentIsAutoLayout) {
      if (originalLayoutAlign !== undefined && "layoutAlign" in newScene) {
        try {
          (newScene as any).layoutAlign = originalLayoutAlign;
        } catch {
          /* ignore */
        }
      }
      if (
        originalLayoutSizingH !== undefined &&
        "layoutSizingHorizontal" in newScene
      ) {
        try {
          (newScene as any).layoutSizingHorizontal = originalLayoutSizingH;
        } catch {
          /* ignore */
        }
      }
      if (
        originalLayoutSizingV !== undefined &&
        "layoutSizingVertical" in newScene
      ) {
        try {
          (newScene as any).layoutSizingVertical = originalLayoutSizingV;
        } catch {
          /* ignore */
        }
      }
      if (originalLayoutGrow !== undefined && "layoutGrow" in newScene) {
        try {
          (newScene as any).layoutGrow = originalLayoutGrow;
        } catch {
          /* ignore */
        }
      }
    } else {
      // Only set x/y when parent is NOT auto-layout (otherwise Figma ignores them)
      newScene.x = originalX;
      newScene.y = originalY;
    }

    // Remove the original node AFTER the new one is in place
    sceneOriginal.remove();

    return {
      success: true,
      nodeId: newScene.id,
      name: newScene.name,
      x: newScene.x,
      y: newScene.y,
    };
  } catch (err: unknown) {
    return {
      success: false,
      nodeId,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
