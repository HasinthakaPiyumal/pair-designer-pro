/// <reference types="@figma/plugin-typings" />

import { applyNodeUpdates } from "./utils";

interface UpdateEntry {
  nodeId: string;
  properties: Record<string, unknown>;
}

export async function batchUpdateNodes(
  params: Record<string, unknown>,
): Promise<unknown> {
  const updates = params.updates as UpdateEntry[];

  if (!updates || !Array.isArray(updates) || updates.length === 0) {
    return { success: false, error: "Missing or empty 'updates' array" };
  }

  const results: Record<string, unknown>[] = [];

  for (const entry of updates) {
    const { nodeId, properties } = entry;

    if (!nodeId) {
      results.push({ nodeId: null, success: false, error: "Missing nodeId" });
      continue;
    }

    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node) {
      results.push({
        nodeId,
        success: false,
        error: `Node not found: ${nodeId}`,
      });
      continue;
    }

    if (!("visible" in node)) {
      results.push({
        nodeId,
        success: false,
        error: `Node ${nodeId} is not a SceneNode`,
      });
      continue;
    }

    try {
      const applied = await applyNodeUpdates(
        node as SceneNode,
        properties || {},
      );
      results.push({
        nodeId: node.id,
        name: node.name,
        type: node.type,
        success: true,
        applied,
      });
    } catch (err: unknown) {
      results.push({
        nodeId,
        success: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const successCount = results.filter((r) => r.success).length;

  return {
    success: successCount === results.length,
    total: results.length,
    succeeded: successCount,
    failed: results.length - successCount,
    results,
  };
}
