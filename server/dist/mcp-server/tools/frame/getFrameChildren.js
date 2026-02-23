import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";
export function registerGetFrameChildrenTool(server) {
    server.tool("get_frame_children", { frameId: z.string() }, async (params) => runFigmaCommand("get_frame_children", params));
}
