import assert from "node:assert/strict";
import test from "node:test";
import { layeredLayout } from "../src/engine/layeredLayout";
import { runDagreLayout } from "../src/engine/layout";

const nodes = ["a", "b", "c", "d"].map((id, i) => ({
  id, width: 60 + i * 8, height: 30 + i * 5,
}));
const edges = [
  { id: "ac", source: "a", target: "c" },
  { id: "bc", source: "b", target: "c" },
  { id: "cd", source: "c", target: "d" },
  { id: "ad", source: "a", target: "d" },
];

for (const rankDir of ["LR", "RL", "TB", "BT"] as const) {
  test(`layered ${rankDir} keeps joins, dimensions and leading edges`, () => {
    const options = { rankDir, nodeAlignment: "leading" as const };
    const points = layeredLayout(nodes, edges, options)!;
    const horizontal = rankDir === "LR" || rankDir === "RL";
    const axis = horizontal ? "x" : "y";
    const cross = horizontal ? "y" : "x";
    const mainSize = horizontal ? "width" : "height";
    const crossSize = horizontal ? "height" : "width";
    const sign = rankDir === "LR" || rankDir === "TB" ? 1 : -1;
    const [a,b,c,d] = nodes.map(n => points.get(n.id)!);
    assert.equal(sign * a[axis] - nodes[0][mainSize]/2, sign * b[axis] - nodes[1][mainSize]/2);
    assert.ok(b[cross] - a[cross] >= (nodes[0][crossSize]+nodes[1][crossSize])/2);
    assert.ok(sign * (c[axis]-b[axis]) > 0 && sign * (d[axis]-c[axis]) > 0);
    assert.deepEqual(points, layeredLayout(nodes, [...edges].reverse(), options));
  });
}

test("cycles and compound graphs retain the Dagre layout", () => {
  const options = { rankDir: "LR" as const, rankSep: 80, edgeSep: 24, nodeSep: 24, spacingFactor: 1 };
  for (const graph of [
    { nodes, edges: [...edges, { id: "da", source: "d", target: "a" }] },
    { nodes: [...nodes, { id: "e", parent: "a", width: 20, height: 20 }], edges },
  ]) {
    assert.equal(layeredLayout(graph.nodes, graph.edges, options), undefined);
    assert.deepEqual(runDagreLayout(graph.nodes, graph.edges, { ...options, layered: true }),
      runDagreLayout(graph.nodes, graph.edges, options));
  }
});
