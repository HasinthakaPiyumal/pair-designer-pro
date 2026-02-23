import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import { randomUUID } from "node:crypto";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { registerTools } from "./tools/registerTools.js";
export function startMcpServer(port = 3056) {
    const app = express();
    app.use(express.json());
    // Map to store transports by session ID
    const transports = new Map();
    const createServer = () => {
        const server = new McpServer({ name: "figma-ai", version: "1.0.0" });
        registerTools(server);
        return server;
    };
    // MCP HTTP endpoint — POST (RPC calls)
    app.post("/mcp", async (req, res) => {
        try {
            const sessionId = req.headers["mcp-session-id"];
            let transport;
            if (sessionId && transports.has(sessionId)) {
                // Reuse existing transport
                transport = transports.get(sessionId);
            }
            else if (!sessionId && isInitializeRequest(req.body)) {
                // New initialization request
                transport = new StreamableHTTPServerTransport({
                    sessionIdGenerator: () => randomUUID(),
                    onsessioninitialized: (newSessionId) => {
                        console.error(`MCP session initialized: ${newSessionId}`);
                        transports.set(newSessionId, transport);
                    },
                });
                transport.onclose = () => {
                    const sid = [...transports.entries()].find(([, t]) => t === transport)?.[0];
                    if (sid) {
                        transports.delete(sid);
                        console.error(`MCP session closed & removed: ${sid}`);
                    }
                };
                // Connect the transport to the MCP server
                const server = createServer();
                await server.connect(transport);
            }
            else if (sessionId && !transports.has(sessionId)) {
                // Session ID provided but unknown (server likely restarted).
                // Return 404 so the MCP client knows to re-initialize.
                res.status(404).json({
                    jsonrpc: "2.0",
                    error: {
                        code: -32001,
                        message: "Session not found. The server may have restarted. Please re-initialize.",
                    },
                    id: null,
                });
                return;
            }
            else {
                // No session ID and not an initialization request
                res.status(400).json({
                    jsonrpc: "2.0",
                    error: {
                        code: -32600,
                        message: "Bad request: no session ID header and this is not an initialization request.",
                    },
                    id: null,
                });
                return;
            }
            await transport.handleRequest(req, res, req.body);
        }
        catch (error) {
            console.error("MCP request error:", error);
            if (!res.headersSent) {
                res.status(500).json({
                    jsonrpc: "2.0",
                    error: {
                        code: -32603,
                        message: "Internal error",
                    },
                    id: null,
                });
            }
        }
    });
    // MCP HTTP endpoint — GET (SSE stream for server-initiated messages)
    app.get("/mcp", async (req, res) => {
        const sessionId = req.headers["mcp-session-id"];
        if (!sessionId || !transports.has(sessionId)) {
            res.status(404).json({
                jsonrpc: "2.0",
                error: {
                    code: -32001,
                    message: "Session not found.",
                },
                id: null,
            });
            return;
        }
        // Delegate to the transport's SSE handling
        const transport = transports.get(sessionId);
        await transport.handleRequest(req, res);
    });
    // MCP HTTP endpoint — DELETE (session teardown)
    app.delete("/mcp", async (req, res) => {
        const sessionId = req.headers["mcp-session-id"];
        if (!sessionId || !transports.has(sessionId)) {
            res.status(404).json({
                jsonrpc: "2.0",
                error: {
                    code: -32001,
                    message: "Session not found.",
                },
                id: null,
            });
            return;
        }
        const transport = transports.get(sessionId);
        await transport.close();
        transports.delete(sessionId);
        console.error(`MCP session deleted: ${sessionId}`);
        res.status(200).json({ ok: true });
    });
    // Health check endpoint
    app.get("/health", (_req, res) => {
        res.json({ status: "ok", sessions: transports.size });
    });
    const httpServer = app.listen(port, () => {
        console.error(`MCP server listening on http://localhost:${port}`);
    });
    return httpServer;
}
