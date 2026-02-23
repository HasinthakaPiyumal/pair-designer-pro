import { PluginMessage } from "../types/message.types";
import { getSelection } from "../commands/common/getSelection";
import { deleteNode } from "../commands/node/deleteNode";

// Phase 2 commands
import { ping } from "../commands/connection/ping";
import { searchComponentsByName } from "../commands/search/searchComponentsByName";
import { getNodeData } from "../commands/node/getNodeData";
import { implementDesignSystem } from "../commands/designSystem/implementDesignSystem";
import {
  saveDesignVariables,
  getDesignVariables,
  updateDesignVariables,
} from "../commands/designSystem/saveDesignVariables";
import { createFromJson } from "../commands/uiDesign/createFromJson";

// Phase 3 commands — generalized update system
import { updateNode } from "../commands/node/updateNode";
import { batchUpdateNodes } from "../commands/node/batchUpdateNodes";
import { cloneNode } from "../commands/node/cloneNode";
import { getPageNodes } from "../commands/node/getPageNodes";

// Screenshot command
import { takeScreenshot } from "../commands/screenshot/takeScreenshot";

// UI update commands
import { applyTailwindClasses } from "../commands/node/applyTailwindClasses";
import { replaceNodeWithHtml } from "../commands/node/replaceNodeWithHtml";
import { reorderNode } from "../commands/node/reorderNode";
import { getNodeList } from "../commands/node/getNodeList";
import { drawVector } from "../commands/node/drawVector";

export class MessageHandler {
  async handle(msg: PluginMessage): Promise<unknown> {
    const commands: Record<
      string,
      (params: Record<string, unknown>) => Promise<unknown>
    > = {
      // Phase 1
      get_selection: getSelection,
      delete_node: deleteNode,

      // Phase 2
      ping: ping,
      search_components_by_name: searchComponentsByName,
      get_node_data: getNodeData,
      implement_design_system: implementDesignSystem,
      save_design_variables: saveDesignVariables,
      get_design_variables: getDesignVariables,
      update_design_variables: updateDesignVariables,
      create_from_json: createFromJson,

      // Phase 3 — generalized update system
      update_node: updateNode,
      batch_update_nodes: batchUpdateNodes,
      clone_node: cloneNode,
      get_page_nodes: getPageNodes,

      // Screenshot
      take_screenshot: takeScreenshot,

      // UI update commands
      apply_tailwind_classes: applyTailwindClasses,
      replace_node_with_html: replaceNodeWithHtml,
      reorder_node: reorderNode,

      // Node list
      get_node_list: getNodeList,

      // Vector drawing
      draw_vector: drawVector,
    };

    const handler = commands[msg.command];
    if (!handler) {
      return { error: `Unknown command: ${msg.command}` };
    }

    return await handler(msg.params);
  }
}
