export async function getSelection(
  _params: Record<string, unknown>,
): Promise<unknown> {
  return figma.currentPage.selection.map((n) => ({
    id: n.id,
    name: n.name,
    type: n.type,
  }));
}
