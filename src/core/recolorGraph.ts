import type { FlowDiagramEdge, FlowDiagramNode } from "../types";
import { getNode, type FlowDocument } from "./document";

type Graph = { nodes: FlowDiagramNode[]; edges: FlowDiagramEdge[] };
const colors = {
  $bgColor: "bgColor",
  $textColor: "textColor",
  $borderColor: "borderColor",
} as const;

function colorChanges(previous: FlowDocument, next: FlowDocument) {
  const changed = new Map<string, Record<string, string>>();
  const equal = (before: any, after: any): boolean => {
    if (Object.is(before, after)) return true;
    if (
      !before ||
      !after ||
      typeof before !== "object" ||
      typeof after !== "object" ||
      Array.isArray(before) !== Array.isArray(after)
    )
      return false;
    const keys = Object.keys(before);
    return (
      keys.length === Object.keys(after).length &&
      keys.every(
        (key) =>
          Object.prototype.hasOwnProperty.call(after, key) &&
          equal(before[key], after[key]),
      )
    );
  };
  const compare = (before: any, after: any, address: string): boolean => {
    if (before === after) return true;
    if (
      !before ||
      !after ||
      typeof before !== "object" ||
      typeof after !== "object" ||
      Array.isArray(before) !== Array.isArray(after)
    )
      return false;
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const key of keys) {
      if (equal(before[key], after[key])) continue;
      if (Object.prototype.hasOwnProperty.call(colors, key)) {
        if (typeof after[key] !== "string" || !after[key]) return false;
        changed.set(address, {
          ...changed.get(address),
          [colors[key]]: after[key],
        });
      } else if (
        (key.startsWith("$") && key !== "$") ||
        !compare(
          before[key],
          after[key],
          key === "$" ? address : `${address}.${key}`,
        )
      )
        return false;
    }
    return true;
  };
  if (!compare(previous, next, "root")) return undefined;
  return changed;
}

export function isColorOnlyUpdate(
  previous: FlowDocument,
  next: FlowDocument,
): boolean {
  return colorChanges(previous, next) !== undefined;
}

export function recolorGraph(
  previous: FlowDocument,
  next: FlowDocument,
  graph: Graph,
): Graph | undefined {
  if (previous === next) return graph;
  const changed = colorChanges(previous, next);
  if (!changed) return undefined;
  const ids = new Set(graph.nodes.map((node) => node.data.id));
  for (const address of changed.keys()) {
    if (!ids.has(address) || !getNode(next, address)) return undefined;
  }
  return {
    edges: graph.edges,
    nodes: graph.nodes.map((node) => {
      const style = changed.get(node.data.id);
      const before = getNode(previous, node.data.id);
      const after = getNode(next, node.data.id);
      if (!style && before === after) return node;
      return {
        ...node,
        data: {
          ...node.data,
          ...(typeof node.data.code === "string"
            ? { code: JSON.stringify(after, null, 2) }
            : {}),
          ...(style
            ? {
                viewProps: { ...node.data.viewProps, ...style },
                config: { ...node.data.config, ...style },
              }
            : {}),
        },
      };
    }),
  };
}
