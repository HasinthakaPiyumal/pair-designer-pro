/// <reference types="@figma/plugin-typings" />

export async function drawVector(
  params: Record<string, unknown>,
): Promise<unknown> {
  const svgContent = params.svgContent as string | undefined;
  const vectorPaths = params.vectorPaths as string | undefined;

  if (!svgContent && !vectorPaths) {
    return {
      success: false,
      error:
        "Must provide either 'svgContent' (full SVG markup) or 'vectorPaths' (SVG path d attribute).",
    };
  }

  const name = (params.name as string) || "Vector";
  const x = (params.x as number) ?? 0;
  const y = (params.y as number) ?? 0;
  const width = params.width as number | undefined;
  const height = params.height as number | undefined;
  const parentId = params.parentId as string | undefined;
  const replaceNodeId = params.replaceNodeId as string | undefined;
  const fillColor = params.fillColor as
    | { r: number; g: number; b: number; a?: number }
    | undefined;
  const strokeColor = params.strokeColor as
    | { r: number; g: number; b: number; a?: number }
    | undefined;
  const strokeWeight = params.strokeWeight as number | undefined;
  const opacity = params.opacity as number | undefined;

  let node: SceneNode;

  // ── Mode 1: Full SVG markup → figma.createNodeFromSvg ─────────────
  if (svgContent) {
    try {
      const svgFrame = figma.createNodeFromSvg(svgContent);
      svgFrame.name = name;

      if (width !== undefined && height !== undefined) {
        svgFrame.resize(width, height);
      } else if (width !== undefined) {
        const scale = width / svgFrame.width;
        svgFrame.resize(width, svgFrame.height * scale);
      } else if (height !== undefined) {
        const scale = height / svgFrame.height;
        svgFrame.resize(svgFrame.width * scale, height);
      }

      if (opacity !== undefined) {
        svgFrame.opacity = opacity;
      }

      node = svgFrame;
    } catch (err: unknown) {
      return {
        success: false,
        error: `Failed to parse SVG: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  } else {
    // ── Mode 2: Raw path data → VectorNode ───────────────────────────
    const vector = figma.createVector();
    vector.name = name;

    try {
      vector.vectorPaths = [{ windingRule: "NONZERO", data: vectorPaths! }];
    } catch (err: unknown) {
      vector.remove();
      return {
        success: false,
        error: `Invalid path data: ${err instanceof Error ? err.message : String(err)}`,
      };
    }

    // Size
    if (width !== undefined && height !== undefined) {
      vector.resize(width, height);
    } else if (width !== undefined) {
      const scale = width / (vector.width || 1);
      vector.resize(width, vector.height * scale);
    } else if (height !== undefined) {
      const scale = height / (vector.height || 1);
      vector.resize(vector.width * scale, height);
    }

    // Fill
    if (fillColor) {
      vector.fills = [
        {
          type: "SOLID",
          color: { r: fillColor.r, g: fillColor.g, b: fillColor.b },
          opacity: fillColor.a ?? 1,
        },
      ];
    }

    // Stroke
    if (strokeColor) {
      vector.strokes = [
        {
          type: "SOLID",
          color: { r: strokeColor.r, g: strokeColor.g, b: strokeColor.b },
          opacity: strokeColor.a ?? 1,
        },
      ];
      vector.strokeWeight = strokeWeight ?? 1;
    } else if (strokeWeight !== undefined) {
      vector.strokeWeight = strokeWeight;
    }

    // Opacity
    if (opacity !== undefined) {
      vector.opacity = opacity;
    }

    node = vector;
  }

  // ── Replace mode ───────────────────────────────────────────────────
  if (replaceNodeId) {
    const targetNode = await figma.getNodeByIdAsync(replaceNodeId);
    if (!targetNode) {
      node.remove();
      return {
        success: false,
        error: `Replace target node not found: ${replaceNodeId}`,
      };
    }
    if (!("x" in targetNode) || !("y" in targetNode)) {
      node.remove();
      return {
        success: false,
        error: `Replace target node ${replaceNodeId} (${targetNode.type}) is not a scene node`,
      };
    }

    const sceneTarget = targetNode as SceneNode;
    const targetParent = sceneTarget.parent;

    // Inherit position & size from the node being replaced
    node.x = sceneTarget.x;
    node.y = sceneTarget.y;
    if ("width" in sceneTarget && "height" in sceneTarget) {
      const tw = (sceneTarget as any).width as number;
      const th = (sceneTarget as any).height as number;
      if (tw > 0 && th > 0) {
        node.resize(tw, th);
      }
    }

    // Place inside the same parent at the same index
    if (targetParent && "appendChild" in targetParent) {
      const parentContainer = targetParent as FrameNode;
      const idx = parentContainer.children.indexOf(sceneTarget as any);

      // Capture layout sizing from the node being replaced so the vector
      // inherits the same sizing behaviour inside auto-layout parents.
      let origLayoutSizingH: string | undefined;
      let origLayoutSizingV: string | undefined;
      let origLayoutAlign: string | undefined;
      let origLayoutGrow: number | undefined;
      if ("layoutSizingHorizontal" in sceneTarget)
        origLayoutSizingH = (sceneTarget as any).layoutSizingHorizontal;
      if ("layoutSizingVertical" in sceneTarget)
        origLayoutSizingV = (sceneTarget as any).layoutSizingVertical;
      if ("layoutAlign" in sceneTarget)
        origLayoutAlign = (sceneTarget as any).layoutAlign;
      if ("layoutGrow" in sceneTarget)
        origLayoutGrow = (sceneTarget as any).layoutGrow;

      parentContainer.appendChild(node);
      if (idx >= 0 && idx < parentContainer.children.length - 1) {
        parentContainer.insertChild(idx, node);
      }

      // Restore layout sizing for auto-layout parents
      const parentIsAuto =
        "layoutMode" in parentContainer &&
        parentContainer.layoutMode !== "NONE";
      if (parentIsAuto) {
        if (origLayoutAlign !== undefined && "layoutAlign" in node) {
          try {
            (node as any).layoutAlign = origLayoutAlign;
          } catch {
            /* ignore */
          }
        }
        if (
          origLayoutSizingH !== undefined &&
          "layoutSizingHorizontal" in node
        ) {
          try {
            (node as any).layoutSizingHorizontal = origLayoutSizingH;
          } catch {
            /* ignore */
          }
        }
        if (origLayoutSizingV !== undefined && "layoutSizingVertical" in node) {
          try {
            (node as any).layoutSizingVertical = origLayoutSizingV;
          } catch {
            /* ignore */
          }
        }
        if (origLayoutGrow !== undefined && "layoutGrow" in node) {
          try {
            (node as any).layoutGrow = origLayoutGrow;
          } catch {
            /* ignore */
          }
        }
      }
    }

    // Remove the original node
    sceneTarget.remove();

    return {
      success: true,
      replaced: true,
      replacedNodeId: replaceNodeId,
      nodeId: node.id,
      name: node.name,
      type: node.type,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
    };
  }

  // ── Placement ──────────────────────────────────────────────────────
  if (parentId) {
    const parent = await figma.getNodeByIdAsync(parentId);
    if (!parent) {
      node.remove();
      return { success: false, error: `Parent node not found: ${parentId}` };
    }
    if (!("appendChild" in parent)) {
      node.remove();
      return {
        success: false,
        error: `Parent node ${parentId} (${parent.type}) cannot contain children`,
      };
    }
    (parent as FrameNode).appendChild(node);
  }

  node.x = x;
  node.y = y;

  return {
    success: true,
    nodeId: node.id,
    name: node.name,
    type: node.type,
    x: node.x,
    y: node.y,
    width: node.width,
    height: node.height,
  };
}
