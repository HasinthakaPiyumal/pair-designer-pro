import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerGetSelectionTool } from "./common/getSelection.js";
import { registerDeleteNodeTool } from "./node/deleteNode.js";

// Phase 2 tools
import { registerCheckConnectionTool } from "./connection/checkConnection.js";
import { registerSearchComponentsByNameTool } from "./search/searchComponentsByName.js";
import { registerGetNodeDataTool } from "./node/getNodeData.js";
import { registerGetDesignSystemTool } from "./designSystem/getDesignSystem.js";
import { registerImplementDesignSystemTool } from "./designSystem/implementDesignSystem.js";
import { registerSaveDesignVariablesTool } from "./designSystem/saveDesignVariables.js";
import { registerGetDesignVariablesTool } from "./designSystem/getDesignVariables.js";
import { registerUpdateDesignVariablesTool } from "./designSystem/updateDesignVariables.js";
import { registerPlanUiDesigningTool } from "./planning/planUiDesigning.js";
import { registerUiDesignTool } from "./uiDesign/uiDesign.js";

// Phase 3 tools — generalized update system
import { registerUpdateNodeTool } from "./node/updateNode.js";
import { registerBatchUpdateNodesTool } from "./node/batchUpdateNodes.js";
import { registerCloneNodeTool } from "./node/cloneNode.js";
import { registerGetPageNodesTool } from "./node/getPageNodes.js";

// Screenshot tool
import { registerTakeScreenshotTool } from "./screenshot/takeScreenshot.js";

// UI update tools
import { registerApplyTailwindClassesTool } from "./node/applyTailwindClasses.js";
import { registerReplaceNodeWithHtmlTool } from "./node/replaceNodeWithHtml.js";
import { registerReorderNodeTool } from "./node/reorderNode.js";
import { registerGetNodeListTool } from "./node/getNodeList.js";
import { registerDrawVectorTool } from "./node/drawVector.js";

export function registerTools(server: McpServer) {
  // Phase 1 tools
  registerGetSelectionTool(server);
  registerDeleteNodeTool(server);

  // Phase 2 tools
  registerCheckConnectionTool(server);
  registerSearchComponentsByNameTool(server);
  registerGetNodeDataTool(server);
  registerGetDesignSystemTool(server);
  registerImplementDesignSystemTool(server);
  registerSaveDesignVariablesTool(server);
  registerGetDesignVariablesTool(server);
  registerUpdateDesignVariablesTool(server);
  registerPlanUiDesigningTool(server);
  registerUiDesignTool(server);

  // Phase 3 tools — generalized update system
  registerUpdateNodeTool(server);
  registerBatchUpdateNodesTool(server);
  registerCloneNodeTool(server);
  registerGetPageNodesTool(server);

  // Screenshot tool
  registerTakeScreenshotTool(server);

  // UI update tools
  registerApplyTailwindClassesTool(server);
  registerReplaceNodeWithHtmlTool(server);
  registerReorderNodeTool(server);

  // Node list tool
  registerGetNodeListTool(server);

  // Vector drawing tool
  registerDrawVectorTool(server);
}
