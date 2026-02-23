/// <reference types="@figma/plugin-typings" />

import { MessageHandler } from "./handlers/MessageHandler";
import { UIConfig } from "./config/ui.config";

figma.showUI(__html__, UIConfig);

const messageHandler = new MessageHandler();

figma.ui.onmessage = async (msg) => {
  const result = await messageHandler.handle(msg);
  figma.ui.postMessage({ id: msg.id, result });
};
