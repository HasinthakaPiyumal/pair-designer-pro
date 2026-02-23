import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";
export function registerAddToFrameTool(server) {
    server.tool("add_to_frame", { frameId: z.string(), nodeId: z.string() }, async (params) => runFigmaCommand("add_to_frame", params));
}
