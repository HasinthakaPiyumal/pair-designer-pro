import { sendToFigma } from "../../plugin-server/index.js";
export function textResult(result) {
    return { content: [{ type: "text", text: JSON.stringify(result) }] };
}
/**
 * Return an MCP image content block (base64 PNG) alongside an optional text
 * summary so LLMs with vision can analyse the screenshot.
 */
export function imageResult(base64, mimeType = "image/png", textSummary) {
    const content = [{ type: "image", data: base64, mimeType }];
    if (textSummary) {
        content.push({ type: "text", text: textSummary });
    }
    return { content };
}
export async function runFigmaCommand(command, params, timeoutMs) {
    const result = await sendToFigma(command, params, timeoutMs);
    return textResult(result);
}
