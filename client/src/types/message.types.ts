export interface PluginMessage {
  id: string;
  command: string;
  params: Record<string, unknown>;
}

export interface MessageResult {
  id: string;
  result: unknown;
}
