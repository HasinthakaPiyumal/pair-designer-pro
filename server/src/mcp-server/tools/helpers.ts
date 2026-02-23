import { sendToFigma } from "../../plugin-server/index.js";

export function textResult(result: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
}

/**
 * Return an MCP image content block (base64 PNG) alongside an optional text
 * summary so LLMs with vision can analyse the screenshot.
 */
export function imageResult(
  base64: string,
  mimeType = "image/png",
  textSummary?: string,
) {
  const content: Array<
    | { type: "image"; data: string; mimeType: string }
    | { type: "text"; text: string }
  > = [{ type: "image" as const, data: base64, mimeType }];
  if (textSummary) {
    content.push({ type: "text" as const, text: textSummary });
  }
  return { content };
}

export async function runFigmaCommand(
  command: string,
  params?: Record<string, unknown>,
  timeoutMs?: number,
) {
  const result = await sendToFigma(command, params, timeoutMs);
  return textResult(result);
}
