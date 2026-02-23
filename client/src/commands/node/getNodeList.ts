/// <reference types="@figma/plugin-typings" />

interface NodeListEntry {
  id: string;
  name: string;
  type: string;
  depth: number;
  parentId: string | null;
  parentName: string | null;
  childCount?: number;
  width?: number;
  height?: number;
  x?: number;
  y?: number;
}

/**
 * Recursively collect a flat list of nodes up to maxDepth levels deep.
 * maxDepth === -1 means unlimited depth.
 */
function collectNodes(
  node: BaseNode,
  depth: number,
  maxDepth: number,
  typeFilter: Set<string> | null,
  results: NodeListEntry[],
): void {
  const parentId = node.parent?.id ?? null;
  const parentName = node.parent?.name ?? null;

  if (!typeFilter || typeFilter.has(node.type)) {
    const entry: NodeListEntry = {
      id: node.id,
      name: node.name,
      type: node.type,
      depth,
      parentId,
      parentName,
    };
    if ("width" in node)
      entry.width = (node as SceneNode & { width: number }).width;
    if ("height" in node)
      entry.height = (node as SceneNode & { height: number }).height;
    if ("x" in node) entry.x = (node as SceneNode).x;
    if ("y" in node) entry.y = (node as SceneNode).y;
    if ("children" in node)
      entry.childCount = (node as ChildrenMixin).children.length;
    results.push(entry);
  }

  // Recurse into children if depth allows
  if ("children" in node && (maxDepth === -1 || depth < maxDepth)) {
    for (const child of (node as ChildrenMixin).children) {
      collectNodes(child, depth + 1, maxDepth, typeFilter, results);
    }
  }
}

export async function getNodeList(
  params: Record<string, unknown>,
): Promise<unknown> {
  const level = (params.level as number) ?? 1;
  const typeFilter =
    Array.isArray(params.types) && params.types.length > 0
      ? new Set(params.types as string[])
      : null;

  let rootNode: BaseNode;

  if (params.nodeId) {
    const found = await figma.getNodeByIdAsync(params.nodeId as string);
    if (!found) {
      return { error: `Node not found: ${params.nodeId}` };
    }
    rootNode = found;
  } else {
    rootNode = figma.currentPage;
  }

  const results: NodeListEntry[] = [];

  if (params.nodeId) {
    // Include the specified root node itself
    collectNodes(rootNode, 0, level, typeFilter, results);
  } else {
    // Start from the page's direct children (skip the PAGE node itself)
    if ("children" in rootNode) {
      for (const child of (rootNode as PageNode).children) {
        collectNodes(child, 1, level, typeFilter, results);
      }
    }
  }

  return {
    total: results.length,
    level,
    rootId: rootNode.id,
    rootName: rootNode.name,
    nodes: results,
  };
}
