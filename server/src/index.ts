#!/usr/bin/env node
import { startPluginServer } from "./plugin-server/index.js";
import { startMcpServer } from "./mcp-server/index.js";

startPluginServer(3055);
startMcpServer(3056);
