import { getNode, type FlowDocument } from "../../src/core/document";
import {
  materializeStepConfigs,
  type ConfigCatalogState,
} from "../workflow-form/catalog";
import {
  configureResources,
  type ResourceMapping,
} from "../workflow-state/resourceMapping";
import mapping from "./mapping.json";
import propertyBindings from "./property-bindings.json";
import propertyState from "./property-state.json";
import propertyView from "./property-view.json";
import { schema } from "./schema";
import sharedBindings from "./shared-bindings.json";
import sharedState from "./shared-state.json";
import sharedView from "./shared-view.json";

export {
  propertyBindings,
  propertyState,
  propertyView,
  schema,
  sharedBindings,
  sharedState,
  sharedView,
};

export function projectSharedExample(
  state: ConfigCatalogState,
  view: FlowDocument = sharedView,
) {
  const resolved = materializeStepConfigs(state);
  return {
    ...view,
    resolved: {
      ...getNode(view, "root.resolved"),
      $content: `\`\`\`json\n${JSON.stringify(resolved, null, 2)}\n\`\`\``,
    },
  };
}

export function createPropertyExample() {
  return configureResources(
    {
      state: propertyState,
      view: propertyView,
      schema,
      bindings: propertyBindings,
    },
    mapping as ResourceMapping,
  );
}
