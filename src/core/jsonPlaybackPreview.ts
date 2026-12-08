import type { FlowDocument } from "./document";

export function projectJsonPlaybackPreview(
  partial: FlowDocument,
  document: FlowDocument,
): FlowDocument {
  const visit = (value: any, original: any): any => {
    if (value === null || typeof value !== "object")
      return typeof value === typeof original ? value : undefined;
    if (!original || typeof original !== "object") return undefined;
    if (Array.isArray(value))
      return Array.isArray(original)
        ? value
            .map((child, index) => visit(child, original[index]))
            .filter((child) => child !== undefined)
        : undefined;
    return Object.fromEntries(
      Object.entries(value).flatMap(([key, child]) => {
        if (!Object.prototype.hasOwnProperty.call(original, key)) return [];
        if (
          key === "$content" &&
          value.$contentFormat === "jsx" &&
          original.$contentFormat === "jsx" &&
          Array.isArray(child) &&
          Array.isArray(original[key])
        )
          return [
            [
              key,
              child.filter(
                (component, index) =>
                  JSON.stringify(component) ===
                  JSON.stringify(original[key][index]),
              ),
            ],
          ];
        if (key.startsWith("$") && key !== "$")
          return JSON.stringify(child) === JSON.stringify(original[key])
            ? [[key, child]]
            : [];
        const next = visit(child, original[key]);
        return next === undefined ? [] : [[key, next]];
      }),
    );
  };
  return visit(partial, document) ?? {};
}
