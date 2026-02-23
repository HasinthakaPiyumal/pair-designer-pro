/// <reference types="@figma/plugin-typings" />

import { applyNodeUpdates } from "./utils";

export async function updateNode(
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

  if (!("visible" in node)) {
    return { success: false, error: `Node ${nodeId} is not a SceneNode` };
  }

  try {
    // Extract nodeId from params, pass the rest as properties
    const { nodeId: _id, ...properties } = params;
    const applied = await applyNodeUpdates(node as SceneNode, properties);

    return {
      success: true,
      nodeId: node.id,
      name: node.name,
      type: node.type,
      applied,
    };
  } catch (err: unknown) {
    return {
      success: false,
      nodeId,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
