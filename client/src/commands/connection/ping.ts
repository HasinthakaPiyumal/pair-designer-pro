/// <reference types="@figma/plugin-typings" />

export async function ping(_params: Record<string, unknown>): Promise<unknown> {
  return {
    success: true,
    timestamp: Date.now(),
    message: "Figma plugin is alive",
  };
}
