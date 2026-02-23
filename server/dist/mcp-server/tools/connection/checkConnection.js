import { isFigmaConnected, getConnectionDiagnostics, sendToFigma, } from "../../../plugin-server/index.js";
import { textResult } from "../helpers.js";
export function registerCheckConnectionTool(server) {
    server.tool("check_connection", `**Call this tool FIRST** before any other Figma operation in a new session. Verifies the socket server and Figma plugin connection is alive via a round-trip ping.

If the connection is healthy, proceed with Figma operations.
If it fails, instruct the user to:
1. Ensure the socket server is running (port 3055).
2. Open the Figma plugin and verify it shows "Connected".
3. Restart both if needed.

Do NOT call any other Figma tool until this returns a successful connection.`, {}, async () => {
        const diagnostics = getConnectionDiagnostics();
        try {
            const wsConnected = isFigmaConnected();
            if (!wsConnected) {
                return textResult({
                    connected: false,
                    wsAlive: false,
                    roundTrip: false,
                    diagnostics,
                    message: `Figma plugin is not connected (client=${diagnostics.clientExists}, readyState=${diagnostics.readyStateLabel}). ` +
                        "Please ensure the Figma plugin is running and connected to the socket server on port 3055.",
                });
            }
            // Attempt a round-trip ping to verify full communication
            try {
                const pingResult = await sendToFigma("ping", {});
                return textResult({
                    connected: true,
                    wsAlive: true,
                    roundTrip: true,
                    pingResult,
                    message: "Connection is healthy. Figma plugin is connected and responding.",
                });
            }
            catch (pingError) {
                const errMsg = pingError instanceof Error ? pingError.message : String(pingError);
                return textResult({
                    connected: false,
                    wsAlive: true,
                    roundTrip: false,
                    diagnostics,
                    message: `WebSocket is connected but Figma plugin is not responding to commands (${errMsg}). Please restart the Figma plugin.`,
                });
            }
        }
        catch (error) {
            const errMsg = error instanceof Error ? error.message : String(error);
            return textResult({
                connected: false,
                wsAlive: false,
                roundTrip: false,
                diagnostics,
                message: `Connection check failed: ${errMsg}`,
            });
        }
    });
}
