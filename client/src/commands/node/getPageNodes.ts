/// <reference types="@figma/plugin-typings" />

import { serializeNodeTree } from "./utils";

export async function getPageNodes(
  params: Record<string, unknown>,
): Promise<unknown> {
  const depth = (params.depth as number) ?? 2;

  let rootNode: BaseNode;

  if (params.nodeId) {
    const node = await figma.getNodeByIdAsync(params.nodeId as string);
    if (!node) {
      return { error: `Node not found: ${params.nodeId}` };
    }
    rootNode = node;
  } else {
    rootNode = figma.currentPage;
  }

  return serializeNodeTree(rootNode, depth);
}
