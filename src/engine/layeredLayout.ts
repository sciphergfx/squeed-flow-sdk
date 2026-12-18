export interface LayeredNode {
  id: string;
  width: number;
  height: number;
  parent?: string;
}

export interface LayeredEdge {
  source: string;
  target: string;
}

export interface LayeredOptions {
  rankDir: "LR" | "RL" | "TB" | "BT";
  spacingFactor?: number;
  rankSep?: number;
  nodeSep?: number;
  nodeAlignment?: "leading" | "center" | "trailing";
}

export interface LayeredPoint {
  x: number;
  y: number;
}

/** Stable topological ranks for flat DAGs. Leave cycles and groups to Dagre. */
export function layeredLayout(
  nodes: readonly LayeredNode[],
  edges: readonly LayeredEdge[],
  options: LayeredOptions,
): Map<string, LayeredPoint> | undefined {
  if (nodes.some(node => node.parent)) return;
  const byId = new Map(nodes.map(node => [node.id, {
    node, incoming: 0, rank: 0, children: [] as string[],
  }]));
  if (byId.size !== nodes.length) return;
  for (const edge of edges) {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target) continue;
    source.children.push(edge.target);
    target.incoming++;
  }
  const queue = [...byId.values()].filter(entry => entry.incoming === 0);
  for (const parent of queue) {
    for (const id of parent.children) {
      const child = byId.get(id)!;
      child.rank = Math.max(child.rank, parent.rank + 1);
      if (--child.incoming === 0) queue.push(child);
    }
  }
  if (queue.length !== nodes.length) return;
  const rows: LayeredNode[][] = [];
  for (const { node, rank } of byId.values()) (rows[rank] ??= []).push(node);
  const horizontal = options.rankDir === "LR" || options.rankDir === "RL";
  const sign = options.rankDir === "RL" || options.rankDir === "BT" ? -1 : 1;
  const main = horizontal ? "width" : "height";
  const cross = horizontal ? "height" : "width";
  const space = Math.max(1, options.spacingFactor ?? 1);
  const gap = Math.max(24, options.nodeSep ?? 24) * space;
  const positions = new Map<string, LayeredPoint>();
  let start = 0;
  for (const row of rows) {
    const depth = row.reduce((max, n) => Math.max(max, n[main]), 0);
    const span = row.reduce((sum, n) => sum + n[cross] + gap, -gap);
    let offset = -span / 2;
    for (const node of row) {
      const inset = options.nodeAlignment === "leading" ? node[main] / 2
        : options.nodeAlignment === "trailing" ? depth - node[main] / 2 : depth / 2;
      const along = sign * (start + inset);
      const across = offset + node[cross] / 2;
      positions.set(node.id, horizontal ? { x: along, y: across } : { x: across, y: along });
      offset += node[cross] + gap;
    }
    start += depth + Math.max(80, options.rankSep ?? 80) * space;
  }
  return positions;
}
