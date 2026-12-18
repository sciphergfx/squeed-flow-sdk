/**
 * Squeed JSON = the source document `createFlowDiagram` compiles into nodes/edges.
 * Node ids are JSON addresses ("root.a.b"); these helpers translate toolbar edits
 * back into `$`-prefixed schema keys at that address. All functions are immutable.
 */
export type FlowDocument = Record<string, any> | any[];

/** Schema keys that live on a node */
export type SqueedNodeKey =
  | "$view"
  | "$label"
  | "$subtitle"
  | "$edited"
  | "$form"
  | "$bgColor"
  | "$textColor"
  | "$borderColor"
  | "$borderStyle"
  | "$borderWidth"
  | "$borderRadius"
  | "$fontSize"
  | "$width"
  | "$height"
  | "$icon"
  | "$content"
  | "$contentFormat"
  | "$reply"
  | "$media"
  | "$collapsed"
  | "$parent"
  | "$outline"
  | "$isNodeAnimated"
  | "$nodeAnimationVariant"
  | "$connections"
  | "$ports";

const ROOT = "root";
// ".#" = duplicate-path marker, "{3}" / " 3" = synthetic count nodes emitted by the compiler
const isDecorator = (seg: string) =>
  seg === "#" || seg.startsWith("{") || /^\s\d*$/.test(seg);

/** "root.a.b.#" → ["a", "b"] */
export function addressToPath(address: string): string[] {
  const segs = address.split(".");
  if (segs[0] === ROOT) segs.shift();
  while (segs.length && isDecorator(segs[segs.length - 1])) segs.pop();
  return segs.filter((s) => !isDecorator(s));
}

/** Children may be nested under a "$" array; mirror the compiler's descent */
export function childContainer(node: any): any {
  if (node == null || typeof node !== "object") return node;
  return Array.isArray(node.$) ? node.$ : node;
}

export function getNode(json: FlowDocument, address: string): any {
  return addressToPath(address).reduce((acc, seg) => {
    if (acc == null) return undefined;
    return childContainer(acc)?.[seg];
  }, json as any);
}

function cloneShallow(v: any) {
  return Array.isArray(v) ? [...v] : { ...v };
}

/** Immutable update of the node at `address` (root address updates the document itself) */
export function updateNode(
  json: FlowDocument,
  address: string,
  fn: (node: any) => any,
): FlowDocument {
  const path = addressToPath(address);
  const walk = (node: any, i: number): any => {
    if (i === path.length) return fn(node);
    const seg = path[i];
    const container = childContainer(node);
    if (container == null || typeof container !== "object") return node;
    const child = walk(container[seg], i + 1);
    if (Object.is(child, container[seg])) return node;
    const nextContainer = cloneShallow(container);
    nextContainer[seg] = child;
    return container !== node ? { ...node, $: nextContainer } : nextContainer;
  };
  return walk(json, 0);
}

/** Leaves gain objects for schema keys; null/undefined reset keys, while empty content is retained. */
export function withKey(node: any, key: string, value: any) {
  const remove =
    (value === "" && key !== "$content") ||
    value === undefined ||
    value === null;
  // Arrays can't carry `$` keys through JSON serialization; use the `{ $key, $: [...] }` wrapper form
  if (Array.isArray(node)) {
    if (remove) return node;
    return { [key]: value, $: [...node] };
  }
  const base = node != null && typeof node === "object" ? { ...node } : {};
  if (node != null && typeof node !== "object") base.$label = String(node);
  if (remove) delete base[key];
  else base[key] = value;
  return base;
}

export function setNodeProp(
  json: FlowDocument,
  address: string,
  key: SqueedNodeKey,
  value: any,
): FlowDocument {
  return updateNode(json, address, (node) =>
    key === "$label" &&
    typeof node === "string" &&
    typeof value === "string" &&
    value !== ""
      ? value
      : withKey(node, key, value),
  );
}
