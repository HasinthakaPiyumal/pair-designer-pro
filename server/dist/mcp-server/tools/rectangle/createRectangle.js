import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";
export function registerCreateRectangleTool(server) {
    server.tool("create_rectangle", { x: z.number(), y: z.number(), width: z.number(), height: z.number() }, async (params) => runFigmaCommand("create_rectangle", params));
}
