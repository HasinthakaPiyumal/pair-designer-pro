import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";
export function registerRemoveFromFrameTool(server) {
    server.tool("remove_from_frame", { nodeId: z.string() }, async (params) => runFigmaCommand("remove_from_frame", params));
}
