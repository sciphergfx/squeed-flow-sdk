import { shapePort } from "./geometry";
import { measureNodeSurface, surfaceBox } from "./nodeSurface";
import type { PortAnchor, PortSide } from "./types";

export interface PropertyRow {
  property: string;
  top: number;
  height: number;
  role?: "source" | "target";
  anchor?: PortAnchor;
  placement?: "config";
  port?: boolean;
}

export function measurePropertyRows(host: HTMLElement): PropertyRow[] {
  const bounds = host.getBoundingClientRect();
  const scale = bounds.height / host.offsetHeight;
  if (!Number.isFinite(scale) || scale <= 0) return [];
  const surface = measureNodeSurface(host);
  const box = {
    x: host.offsetWidth / 2,
    y: host.offsetHeight / 2,
    w: host.offsetWidth,
    h: host.offsetHeight,
  };
  const portBox = surface ? surfaceBox(box, surface) : box;
  const elements = [
    ...host.querySelectorAll<HTMLElement>("[data-flow-property]"),
  ];
  const declarations = new Map<
    string,
    { side: PortSide; role?: "source" | "target"; placement?: "config" }
  >();
  const geometry = new Map<string, { top: number; height: number }>();
  for (const element of elements) {
    const property = element.dataset.flowProperty;
    if (!property) continue;
    const side = element.dataset.flowPortSide;
    if (side && ["top", "right", "bottom", "left"].includes(side)) {
      const role = element.dataset.flowPortRole;
      declarations.set(property, {
        side: side as PortSide,
        ...(role === "source" || role === "target" ? { role } : {}),
        ...(element.dataset.flowPortPlacement === "config"
          ? { placement: "config" as const }
          : {}),
      });
      continue;
    }
    if (geometry.has(property)) continue;
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    geometry.set(property, {
      top: Math.round(((rect.top - bounds.top) / scale) * 1000) / 1000,
      height: Math.round((rect.height / scale) * 1000) / 1000,
    });
  }
  const seen = new Set<string>();
  return elements.flatMap((element) => {
    if (element.closest(".flow-sdk-node") !== host) return [];
    const property = element.dataset.flowProperty;
    if (!property || seen.has(property)) return [];
    const declaration = declarations.get(property);
    const row = geometry.get(property);
    if (declaration) {
      seen.add(property);
      if (row)
        // A row-backed port sits on its own row; edge layout then uses the
        // row position instead of the node surface midpoint.
        return [
          {
            property,
            top: row.top,
            height: row.height,
            port: true,
            role: declaration.role ?? "target",
          },
        ];
      const anchor = shapePort(portBox, declaration.side, 0.5);
      return [
        {
          property,
          top: row?.top ?? anchor.y,
          height: row?.height ?? 0,
          anchor,
          ...(declaration.role ? { role: declaration.role } : {}),
          ...(declaration.placement ? { placement: declaration.placement } : {}),
        },
      ];
    }
    if (!row) return [];
    seen.add(property);
    const role = element.dataset.flowPortRole;
    return [
      {
        property,
        top: row.top,
        height: row.height,
        ...(role === "source" || role === "target" ? { role } : {}),
      },
    ];
  });
}
