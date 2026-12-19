export interface RuntimeReference {
  path: string;
  label: string;
  /** Number of items observed in the latest workflow run. */
  arrayLength?: number;
}

export interface RuntimePart {
  kind: "text" | "reference" | "conditional";
  text: string;
  paths: string[];
  fallback?: string;
  /** Joins path i+1 to the chain: "or" (||) or "and" (&&). */
  connectors?: ("or" | "and")[];
  /** Conditional text: conditions joined by their connectors. */
  conditions?: RuntimeCondition[];
}

export interface RuntimeCondition {
  path: string;
  /** ==, ===, !=, !==, >, >=, <, <=, contains, not contains */
  operator: string;
  value: string;
  /** Compare against a reference instead of the literal `value`. */
  valuePath?: string;
  /** Joins this row to the previous one. */
  connector: "and" | "or";
}

export interface RuntimeBindingValue {
  mode: "reference" | "condition" | "template" | "json";
  parts: RuntimePart[];
  conditions: RuntimeCondition[];
  fields: { key: string; parts: RuntimePart[] }[];
}

export const runtimePart = (
  kind: RuntimePart["kind"] = "reference",
): RuntimePart => ({ kind, text: "", paths: [""] });
/** `items[0].id` and `items.0.id` name the same value at runtime. */
const normalizePath = (path: string) => path.replace(/\[(\d+)\]/g, ".$1");

const validPath = (rawPath: string) =>
  /^[A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*|\.[0-9]+)+$/.test(normalizePath(rawPath)) &&
  !normalizePath(rawPath)
    .split(".")
    .some((key) => ["__proto__", "constructor", "prototype"].includes(key));


export function serializeRuntimeBinding(
  value: RuntimeBindingValue,
  references: readonly RuntimeReference[],
): string {
  const allowed = new Set(references.map((reference) => reference.path));
  // A path under an offered reference is allowed too, e.g.
  // `steps.whoami.result.login` from `steps.whoami.result`: step outputs have
  // no declared shape, so sub-paths cannot be listed up front.
  const allowedPath = (path: string) => {
    const normalized = normalizePath(path);
    return (
      allowed.has(path) ||
      allowed.has(normalized) ||
      [...allowed].some((base) =>
        normalized.startsWith(`${normalizePath(base)}.`),
      )
    );
  };
  const referenceText = (part: RuntimePart) => {
    if (
      !part.paths.length ||
      part.paths.some((path) => !validPath(path) || !allowedPath(path))
    )
      throw new Error("Choose an available reference.");
    const chain = part.paths
      .map((path, index) =>
        index === 0
          ? path
          : `${part.connectors?.[index - 1] === "and" ? "&&" : "||"} ${path}`,
      )
      .join(" ");
    return part.fallback === undefined
      ? chain
      : `${chain} || ${JSON.stringify(part.fallback)}`;
  };
  const plainText = (text: string) => {
    if (text.includes("{{") || text.includes("}}"))
      throw new Error("Use a reference part for dynamic values.");
    return text;
  };
  const render = (parts: RuntimePart[]) =>
    parts
      .map((part) => {
        if (part.kind === "text") return plainText(part.text);
        if (part.kind === "conditional") {
          const rows = part.conditions ?? [];
          if (!rows.length) throw new Error("Add a condition.");
          const condition = rows
            .map((row, index) => {
              if (!validPath(row.path) || !allowedPath(row.path))
                throw new Error("Choose an available reference.");
              const target = row.valuePath
                ? row.valuePath
                : JSON.stringify(row.value ?? "");
              const text = row.operator
                ? `${row.path} ${row.operator} ${target}`
                : row.path;
              if (index === 0) return text;
              return `${row.connector === "or" ? " || " : " && "}${text}`;
            })
            .join("");
          return `{{#if ${condition}}}${plainText(part.text)}{{/if}}`;
        }
        return `{{${referenceText(part)}}}`;
      })
      .join("");
  if (value.mode === "condition") {
    if (!value.conditions.length) throw new Error("Add a condition.");
    return value.conditions
      .map((condition, index) => {
        if (!validPath(condition.path) || !allowedPath(condition.path))
          throw new Error("Choose an available reference.");
        const target = condition.valuePath
          ? `{{${condition.valuePath}}}`
          : JSON.stringify(condition.value);
        const row = condition.operator
          ? `{{${condition.path}}} ${condition.operator} ${target}`
          : `{{${condition.path}}}`;
        if (index === 0) return row;
        return `${condition.connector === "or" ? " || " : " && "}${row}`;
      })
      .join("");
  }
  if (value.mode === "reference") {
    if (value.parts.length !== 1 || value.parts[0].kind !== "reference")
      throw new Error("Choose one reference binding.");
    return render(value.parts);
  }
  if (value.mode === "json") {
    const keys = value.fields.map((field) => field.key);
    if (
      !keys.length ||
      new Set(keys).size !== keys.length ||
      keys.some(
        (key) =>
          !key || ["__proto__", "constructor", "prototype"].includes(key),
      )
    )
      throw new Error("Output field names must be unique and nonempty.");
    return JSON.stringify(
      Object.fromEntries(
        value.fields.map((field) => [field.key, render(field.parts)]),
      ),
    );
  }
  return render(value.parts);
}

const CONDITION_OPERATORS = [
  "not contains",
  "contains",
  "===",
  "!==",
  "==",
  "!=",
  ">=",
  "<=",
  ">",
  "<",
];

/** `{{a}} == "x" && {{b}} != "y"` → rows; undefined when the text is not a chain. */
function parseConditions(text: string): RuntimeCondition[] | undefined {
  const pattern =
    /\{\{\s*([^{}]+?)\s*\}\}\s*(not contains|contains|===|!==|==|!=|>=|<=|>|<)\s*(\{\{\s*([^{}]+?)\s*\}\}|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|-?\d+(?:\.\d+)?)\s*(&&|\|\||$)/g;
  const conditions: RuntimeCondition[] = [];
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index !== offset) return undefined;
    const path = match[1].trim();
    if (!validPath(path) || !CONDITION_OPERATORS.includes(match[2]))
      return undefined;
    let value = match[3];
    let valuePath: string | undefined;
    if (value.startsWith("{{")) valuePath = (match[4] ?? "").trim();
    else if (value.startsWith('"') || value.startsWith("'"))
      value = value.slice(1, -1).replace(/\\(.)/g, "$1");
    conditions.push({
      path,
      operator: match[2],
      value: valuePath ? "" : value,
      valuePath,
      connector: conditions.length === 0 ? "and" : match[5] === "||" ? "or" : "and",
    });
    offset = match.index! + match[0].length;
  }
  if (!conditions.length || offset !== text.length) return undefined;
  return conditions;
}

/** `a || b && c == "x"` → rows (no braces; used inside `{{#if}}`). */
function parseNamedConditions(text: string): RuntimeCondition[] {
  const rows: RuntimeCondition[] = [];
  const segments = text.split(/\s*(\|\||&&)\s*/);
  for (let index = 0; index < segments.length; index += 2) {
    const row = segments[index].trim();
    if (!row) return [];
    const comparison = row.match(
      /^([^\s]+)\s*(not contains|contains|===|!==|==|!=|>=|<=|>|<)\s*(\{\{\s*([^{}]+?)\s*\}\}|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|-?\d+(?:\.\d+)?)$/,
    );
    const connector = index === 0 ? "and" : segments[index - 1] === "||" ? "or" : "and";
    if (!comparison) {
      // `path == other.path` (bare reference on the right) is allowed too.
      const bare = row.match(
        /^([^\s]+)\s*(not contains|contains|===|!==|==|!=|>=|<=|>|<)\s*([^\s]+)$/,
      );
      if (bare && /[.[]/.test(bare[3])) {
        rows.push({
          path: bare[1],
          operator: bare[2],
          value: "",
          valuePath: bare[3],
          connector,
        });
        continue;
      }
      rows.push({ path: row, operator: "", value: "", connector });
      continue;
    }
    const value = comparison[3];
    rows.push({
      path: comparison[1],
      operator: comparison[2],
      value: value.startsWith("{{") ? "" : value.replace(/^["']|["']$/g, ""),
      valuePath: value.startsWith("{{") ? (comparison[4] ?? "").trim() : undefined,
      connector,
    });
  }
  return rows;
}

export async function parseRuntimeBinding(
  text: string,
): Promise<RuntimeBindingValue> {
  const ts = await import("typescript");
  const fallbackPart = (expression: string): RuntimePart => {
    const source = ts.createSourceFile(
      "binding.ts",
      `(${expression})`,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS,
    );
    if (
      (source as unknown as { parseDiagnostics: unknown[] }).parseDiagnostics
        .length
    )
      throw new Error("Unsupported reference expression.");
    const statement = source.statements[0];
    if (!statement || !ts.isExpressionStatement(statement))
      throw new Error("Unsupported reference expression.");
    const part = runtimePart();
    part.paths = [];
    part.connectors = [];
    const visit = (node: import("typescript").Expression) => {
      if (ts.isParenthesizedExpression(node)) return visit(node.expression);
      if (
        ts.isBinaryExpression(node) &&
        (node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
          node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)
      ) {
        visit(node.left);
        part.connectors!.push(
          node.operatorToken.kind === ts.SyntaxKind.BarBarToken ? "or" : "and",
        );
        visit(node.right);
        return;
      }
      if (ts.isStringLiteral(node)) {
        if (part.fallback !== undefined)
          throw new Error("Multiple fallback values.");
        part.fallback = node.text;
        return;
      }
      const path = node.getText(source);
      if (!validPath(path) || part.fallback !== undefined)
        throw new Error("Unsupported reference expression.");
      part.paths.push(path);
    };
    visit(statement.expression);
    if (!part.paths.length) throw new Error("A binding needs a reference.");
    return part;
  };
  const partsOf = (input: string): RuntimePart[] => {
    const parts: RuntimePart[] = [];
    let offset = 0;
    const tokens = /\{\{([\s\S]*?)\}\}/g;
    for (const match of input.matchAll(tokens)) {
      const index = match.index!;
      if (index < offset) continue;
      if (index > offset)
        parts.push({
          ...runtimePart("text"),
          text: input.slice(offset, index),
        });
      const expression = match[1].trim();
      if (expression.startsWith("#if ")) {
        const end = input.indexOf("{{/if}}", index + match[0].length);
        if (end < 0) throw new Error("Unclosed condition.");
        const part = runtimePart("conditional");
        part.text = input.slice(index + match[0].length, end);
        part.conditions = parseNamedConditions(expression.slice(4).trim());
        if (!part.conditions.length) throw new Error("Unsupported condition.");

        parts.push(part);
        offset = end + 7;
      } else {
        parts.push(fallbackPart(expression));
        offset = index + match[0].length;
      }
    }
    if (offset < input.length)
      parts.push({ ...runtimePart("text"), text: input.slice(offset) });
    return parts;
  };
  const base: RuntimeBindingValue = {
    mode: "reference",
    parts: [runtimePart()],
    conditions: [],
    fields: [],
  };
  if (!text) return base;
  if (text.trim().startsWith("{")) {
    try {
      const object = JSON.parse(text);
      if (
        object &&
        typeof object === "object" &&
        !Array.isArray(object) &&
        Object.values(object).every((value) => typeof value === "string")
      )
        return {
          ...base,
          mode: "json",
          fields: Object.entries(object).map(([key, value]) => ({
            key,
            parts: partsOf(value as string),
          })),
        };
    } catch {}
  }
  const conditions = parseConditions(text);
  if (conditions) return { ...base, mode: "condition", conditions };
  const parts = partsOf(text);
  return {
    ...base,
    mode:
      parts.length === 1 && parts[0].kind === "reference"
        ? "reference"
        : "template",
    parts,
  };
}
