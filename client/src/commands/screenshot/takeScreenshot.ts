/// <reference types="@figma/plugin-typings" />

/**
 * Take a screenshot (PNG export) of a Figma node or the current selection.
 *
 * Returns a base64-encoded PNG string that can be sent back through the MCP
 * server as an image content block for visual analysis.
 */
export async function takeScreenshot(
  params: Record<string, unknown>,
): Promise<unknown> {
  const scale = (params.scale as number) ?? 1;

  let node: SceneNode | null = null;

  // 1. Explicit nodeId
  if (params.nodeId) {
    const found = await figma.getNodeByIdAsync(params.nodeId as string);
    if (!found) {
      return { success: false, error: `Node not found: ${params.nodeId}` };
    }
    if (!("exportAsync" in found)) {
      return {
        success: false,
        error: `Node ${params.nodeId} (${found.type}) does not support export`,
      };
    }
    node = found as SceneNode;
  }

  // 2. Fall back to the current selection
  if (!node) {
    const selection = figma.currentPage.selection;
    if (selection.length === 0) {
      return {
        success: false,
        error:
          "No nodeId provided and nothing is selected. Please provide a nodeId or select a node in Figma.",
      };
    }
    node = selection[0];
  }

  try {
    const bytes = await node.exportAsync({
      format: "PNG",
      constraint: { type: "SCALE", value: scale },
    });

    // Convert Uint8Array → base64
    const base64 = figma.base64Encode(bytes);

    return {
      success: true,
      nodeId: node.id,
      name: node.name,
      type: node.type,
      width: "width" in node ? node.width : undefined,
      height: "height" in node ? node.height : undefined,
      format: "png",
      base64,
    };
  } catch (err: unknown) {
    return {
      success: false,
      nodeId: node.id,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
