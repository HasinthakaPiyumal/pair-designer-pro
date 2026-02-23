import { WebSocketServer, WebSocket } from "ws";

let figmaClient: WebSocket | null = null;
const pending = new Map<string, (result: unknown) => void>();

export function startPluginServer(port = 3055) {
  const wss = new WebSocketServer({ port });

  wss.on("error", (err) => {
    console.error(`Plugin server error: ${err.message}`);
  });

  wss.on("connection", (ws) => {
    // Close the previous client if one exists (single-client model)
    if (
      figmaClient &&
      figmaClient !== ws &&
      figmaClient.readyState === WebSocket.OPEN
    ) {
      console.error(
        "Replacing existing Figma plugin connection with a new one.",
      );
      figmaClient.close();
    }

    figmaClient = ws;
    console.error(`Figma plugin connected`);

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(data.toString()) as {
          id: string;
          result: unknown;
        };
        const resolve = pending.get(msg.id);
        if (resolve) {
          pending.delete(msg.id);
          resolve(msg.result);
        }
      } catch (err) {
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

export function isFigmaConnected(): boolean {
  return figmaClient !== null && figmaClient.readyState === WebSocket.OPEN;
}

/** Return diagnostic info about the WebSocket state (for debugging). */
export function getConnectionDiagnostics(): {
  clientExists: boolean;
  readyState: number | null;
  readyStateLabel: string;
  pendingCommands: number;
} {
  const RS_LABELS: Record<number, string> = {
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

export function sendToFigma(
  command: string,
  params: Record<string, unknown> = {},
  timeoutMs = 30_000,
): Promise<unknown> {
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
        reject(
          new Error(
            `Request timed out after ${timeoutMs / 1000}s [command=${command}]`,
          ),
        );
      }
    }, timeoutMs);
  });
}
