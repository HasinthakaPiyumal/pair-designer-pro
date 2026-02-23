/// <reference types="@figma/plugin-typings" />

export async function searchComponentsByName(
  params: Record<string, unknown>,
): Promise<unknown> {
  const searchName = (params.name as string)?.toLowerCase();
  if (!searchName) {
    return { error: "Missing required parameter: name" };
  }

  const results: Array<{
    name: string;
    nodeId: string;
    type: string;
    pageName: string;
  }> = [];

  // Search across all pages
  for (const page of figma.root.children) {
    // We need to load the page to access its children
    try {
      await page.loadAsync();
    } catch {
      // If we can't load the page, skip it
      continue;
    }

    const matchingNodes = page.findAll((node) =>
      node.name.toLowerCase().includes(searchName),
    );

    for (const node of matchingNodes) {
      results.push({
        name: node.name,
        nodeId: node.id,
        type: node.type,
        pageName: page.name,
      });
    }
  }

  return results;
}
