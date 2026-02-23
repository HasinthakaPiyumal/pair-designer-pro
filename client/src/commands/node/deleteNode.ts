export async function deleteNode(
  params: Record<string, unknown>,
): Promise<unknown> {
  const node = await figma.getNodeByIdAsync(params.nodeId as string);
  if (node) node.remove();
  return { success: !!node };
}
