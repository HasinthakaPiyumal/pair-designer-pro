import { z } from "zod";
import { runFigmaCommand } from "../helpers.js";
export function registerCreateFrameTool(server) {
    server.tool("create_frame", {
        name: z.string().optional(),
        x: z.number().optional(),
        y: z.number().optional(),
        width: z.number().optional(),
        height: z.number().optional(),
        backgroundColor: z
            .object({ r: z.number(), g: z.number(), b: z.number() })
            .optional(),
    }, async (params) => runFigmaCommand("create_frame", params));
}
