import { WebSocketServer, WebSocket } from "ws";
let figmaClient = null;
const pending = new Map();
export function startPluginServer(port = 3055) {
    const wss = new WebSocketServer({ port });
    wss.on("error", (err) => {
        console.error(`Plugin server error: ${err.message}`);
    });
    wss.on("connection", (ws) => {
        // Close the previous client if one exists (single-client model)
        if (figmaClient &&
            figmaClient !== ws &&
            figmaClient.readyState === WebSocket.OPEN) {
            console.error("Replacing existing Figma plugin connection with a new one.");
            figmaClient.close();
        }
        figmaClient = ws;
        console.error(`Figma plugin connected`);
        ws.on("message", (data) => {
            try {
                const msg = JSON.parse(data.toString());
                const resolve = pending.get(msg.id);
                if (resolve) {
                    pending.delete(msg.id);
                    resolve(msg.result);
                }
            }
            catch (err) {
                console.error("Failed to parse message from Figma plugin:", err);
            }
        });
        ws.on("close", () => {
            // Only clear figmaClient if THIS socket is still the active one
            if (figmaClient === ws) {
                figmaClient = null;
                console.error("Figma plugin disconnected.");
            }
        });
        ws.on("error", (err) => {
            console.error(`Figma plugin WebSocket error: ${err.message}`);
            if (figmaClient === ws) {
                figmaClient = null;
            }
        });
    });
    console.error(`Plugin server listening on ws://localhost:${port}`);
    return wss;
}
export function isFigmaConnected() {
    return figmaClient !== null && figmaClient.readyState === WebSocket.OPEN;
}
/** Return diagnostic info about the WebSocket state (for debugging). */
export function getConnectionDiagnostics() {
    const RS_LABELS = {
        0: "CONNECTING",
        1: "OPEN",
        2: "CLOSING",
        3: "CLOSED",
    };
    const rs = figmaClient?.readyState ?? null;
    return {
        clientExists: figmaClient !== null,
        readyState: rs,
        readyStateLabel: rs !== null ? (RS_LABELS[rs] ?? "UNKNOWN") : "NO_CLIENT",
        pendingCommands: pending.size,
    };
}
export function sendToFigma(command, params = {}, timeoutMs = 30_000) {
    return new Promise((resolve, reject) => {
        if (!figmaClient || figmaClient.readyState !== WebSocket.OPEN) {
            return reject(new Error("Figma plugin not connected"));
        }
        const id = `${Date.now()}-${Math.random()}`;
        pending.set(id, resolve);
        figmaClient.send(JSON.stringify({ id, command, params }));
        setTimeout(() => {
            if (pending.has(id)) {
                pending.delete(id);
                reject(new Error(`Request timed out after ${timeoutMs / 1000}s [command=${command}]`));
            }
        }, timeoutMs);
    });
}
