import { Fragment, useEffect, useState, type ReactNode } from "react";
import {
  PiArrowBendDownRight,
  PiArrowsClockwise,
  PiCheck,
  PiInfo,
  PiLightning,
  PiPlus,
  PiQuotes,
  PiSignIn,
  PiTimer,
  PiTrash,
  PiX,
} from "react-icons/pi";
import { ToolbarIconButton, ToolbarSelect } from "../components/toolbarControls";
import {
  parseRuntimeBinding,
  runtimePart,
  serializeRuntimeBinding,
  type RuntimeBindingValue,
  type RuntimeCondition,
  type RuntimePart,
  type RuntimeReference,
} from "../utils/runtimeBindings";

const MODES: Record<RuntimeBindingValue["mode"], string> = {
  reference: "Reference",
  condition: "Equals",
  template: "Text template",
  json: "JSON output",
};

const MODE_HINTS: Record<RuntimeBindingValue["mode"], string> = {
  reference:
    'Sends one value, e.g. {{steps.rows.result}}; falls back to the default when it is empty.',
  condition:
    'Builds a true/false check, e.g. {{steps.rows.result}} == "ok" && {{event.name}} == "users.updated".',
  template:
    'Joins text and values, e.g. "Hello, {{event.name}}" or "Run {{steps.rows.result.id}}"',
  json:
    'Builds an object, e.g. {"id": "{{steps.rows.result.id}}", "name": "{{event.name}}"}',
};

const OPERATORS: { value: string; label: string }[] = [
  { value: "==", label: "Equals" },
  { value: "!=", label: "Does not equal" },
  { value: "contains", label: "Contains" },
  { value: "not contains", label: "Does not contain" },
  { value: ">", label: "Greater than" },
  { value: ">=", label: "Greater than or equal" },
  { value: "<", label: "Less than" },
  { value: "<=", label: "Less than or equal" },
];

const PART_KINDS: Record<RuntimePart["kind"], string> = {
  reference: "Reference",
  text: "Text",
  conditional: "Conditional text",
};

/** Form select: the same combobox every other field uses. */
/** Leading icon that tells the user what a reference points at. */
const referenceIcon = (path: string) => {
  const size = 14;
  if (!path) return <PiPlus size={size} />;
  if (path.startsWith("steps.")) return <PiArrowsClockwise size={size} />;
  if (path.startsWith("event.")) return <PiLightning size={size} />;
  if (path.startsWith("input.")) return <PiSignIn size={size} />;
  if (path.startsWith("execution.")) return <PiTimer size={size} />;
  return <PiQuotes size={size} />;
};

function Select({
  label,
  value,
  options,
  disabled,
  onChange,
  action,
  icon,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; description?: string }[];
  disabled: boolean;
  onChange: (value: string) => void;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          fontSize: 15,
          marginBottom: 6,
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {icon}
          {label}
        </span>
        {action}
      </div>
      <span data-form-select="" style={{ display: "block" }}>
        <ToolbarSelect
          aria-label={label}
          title=""
          value={value}
          disabled={disabled}
          labelCase="preserve"
          onValueChange={onChange}
        >
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              {...(option.description ? { description: option.description } : {})}
            >
              {option.label}
            </option>
          ))}
        </ToolbarSelect>
      </span>
    </div>
  );
}

/** One form row: label, control, then the shared 12px gap. */
function Field({ children }: { children: ReactNode }) {
  return <div data-form-field="" style={{ padding: "0 0 12px" }}>{children}</div>;
}

/** Condition rows shared by Equals mode and Conditional text. */
const CONNECTORS = [
  { value: "and", label: "And" },
  { value: "or", label: "Or" },
];

const CUSTOM_PATH = "__custom__";
const CUSTOM_VALUE = "__value__";

/** Right-hand side of a comparison: a literal or another reference. */
function ValueField({
  references,
  value,
  valuePath,
  disabled,
  onChange,
}: {
  references: RuntimeReference[];
  value: string;
  valuePath?: string;
  disabled: boolean;
  onChange: (patch: { value?: string; valuePath?: string }) => void;
}) {
  return (
    <>
      <Field>
        <Select
          icon={referenceIcon(valuePath ?? "")}
          label="Value source"
          value={valuePath ?? CUSTOM_VALUE}
          disabled={disabled}
          options={[
            { value: CUSTOM_VALUE, label: "Custom value" },
            ...references.map((reference) => ({
              value: reference.path,
              label: reference.label,
            })),
          ]}
          onChange={(next) =>
            onChange(
              next === CUSTOM_VALUE
                ? { valuePath: undefined }
                : { valuePath: next },
            )
          }
        />
      </Field>
      {valuePath === undefined && (
        <Field>
          <label>
            Value
            <input
              aria-label="Comparison value"
              placeholder="Value to compare"
              disabled={disabled}
              value={value}
              onChange={(event) => onChange({ value: event.target.value })}
            />
          </label>
        </Field>
      )}
    </>
  );
}

function ConditionRows({
  conditions,
  references,
  disabled,
  onChange,
}: {
  conditions: RuntimeCondition[];
  references: RuntimeReference[];
  disabled: boolean;
  onChange: (conditions: RuntimeCondition[]) => void;
}) {
  const updateRow = (index: number, patch: Partial<RuntimeCondition>) =>
    onChange(
      conditions.map((entry, position) =>
        position === index ? { ...entry, ...patch } : entry,
      ),
    );
  return (
    <>
      {conditions.map((condition, index) => (
        <Fragment key={index}>
          <Field>
            <Select
              icon={referenceIcon(condition.path)}
              label={index > 0 ? `Reference (${condition.connector === "or" ? "Or" : "And"})` : "Reference"}
              value={condition.path}
              disabled={disabled}
              options={[
                { value: "", label: "Select reference" },
                ...references.map((reference) => ({
                  value: reference.path,
                  label: reference.label,
                })),
              ]}
              onChange={(next) => updateRow(index, { path: next })}
              action={
                conditions.length > 1 ? (
                  <ToolbarIconButton
                    aria-label="Remove condition"
                    title="Remove condition"
                    icon={<PiTrash size={14} />}
                    size="xs"
                    variant="ghost"
                    rememberAction={false}
                    disabled={disabled}
                    onClick={() =>
                      onChange(conditions.filter((_, position) => position !== index))
                    }
                  />
                ) : undefined
              }
            />
          </Field>
          <Field>
            <Select
              label="Condition"
              value={condition.operator}
              disabled={disabled}
              options={[
                { value: "", label: "Is truthy" },
                { value: "__and", label: "And" },
                { value: "__or", label: "Or" },
                ...OPERATORS,
              ]}
              onChange={(next) => {
                if (next === "__and" || next === "__or") {
                  updateRow(index, {
                    connector: next === "__or" ? "or" : "and",
                  });
                  return;
                }
                updateRow(index, {
                  operator: next,
                  value: next ? condition.value : "",
                  valuePath: next ? condition.valuePath : undefined,
                });
              }}
            />
          </Field>
          {condition.operator ? (
            <ValueField
              references={references}
              value={condition.value}
              valuePath={condition.valuePath}
              disabled={disabled}
              onChange={(patch) =>
                updateRow(index, {
                  value: patch.valuePath ? "" : patch.value ?? "",
                  valuePath: patch.valuePath,
                })
              }
            />
          ) : null}
        </Fragment>
      ))}
      <button
        type="button"
        disabled={disabled}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          margin: "-4px 0 12px",
          padding: 0,
          border: 0,
          background: "transparent",
          color: "inherit",
          font: "inherit",
          fontSize: 13,
          opacity: 0.8,
          cursor: disabled ? "default" : "pointer",
        }}
        onClick={() =>
          onChange([
            ...conditions,
            { path: "", operator: "==", value: "", connector: "and" },
          ])
        }
      >
        <PiPlus size={12} />
        Add condition
      </button>
    </>
  );
}

function Parts({
  parts,
  references,
  onChange,
  disabled,
  allowAddPart = true,
}: {
  parts: RuntimePart[];
  references: RuntimeReference[];
  onChange: (parts: RuntimePart[]) => void;
  disabled: boolean;
  allowAddPart?: boolean;
}) {
  const [customPaths, setCustomPaths] = useState<Record<string, boolean>>({});
  const update = (index: number, patch: Partial<RuntimePart>) =>
    onChange(
      parts.map((part, position) =>
        position === index ? { ...part, ...patch } : part,
      ),
    );
  return (
    <>
      {parts.map((part, index) => (
        <fieldset
          data-binding-part={index}
          aria-label={`Binding part ${index + 1}`}
          key={index}
          style={{
            border: 0,
            padding: 0,
            margin: 0,
            minWidth: 0,
            borderTop:
              index > 0
                ? "1px solid color-mix(in srgb, currentColor 12%, transparent)"
                : undefined,
            paddingTop: index > 0 ? 12 : 0,
          }}
        >
          <Field>
            <Select
              label="Type"
              value={part.kind}
              disabled={disabled}
              onChange={(next) =>
                update(index, { kind: next as RuntimePart["kind"] })
              }
              options={Object.entries(PART_KINDS).map(([kind, title]) => ({
                value: kind,
                label: title,
              }))}
              action={
                <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                  <ToolbarIconButton
                    aria-label={`Remove part ${index + 1}`}
                    title="Remove part"
                    icon={<PiTrash size={14} />}
                    size="xs"
                    variant="ghost"
                    rememberAction={false}
                    disabled={disabled}
                    onClick={() =>
                      onChange(
                        parts.filter((_, position) => position !== index),
                      )
                    }
                  />
                </div>
              }
            />
          </Field>
          {part.kind !== "text" &&
            part.paths.map((path, referenceIndex) => {
              const key = `${index}:${referenceIndex}`;
              const listed = references.some(
                (reference) => reference.path === path,
              );
              const custom = path ? !listed : !!customPaths[key];
              const setPath = (next: string) =>
                update(index, {
                  paths: part.paths.map((entry, position) =>
                    position === referenceIndex ? next : entry,
                  ),
                });
              return (
                <Fragment key={referenceIndex}>
                  {part.kind === "reference" && referenceIndex > 0 && (
                    <Field>
                      <Select
                        label="Combine with"
                        value={part.connectors?.[referenceIndex - 1] ?? "or"}
                        disabled={disabled}
                        options={CONNECTORS}
                        onChange={(next) =>
                          update(index, {
                            connectors: part.paths
                              .slice(1)
                              .map((_, position) =>
                                position === referenceIndex - 1
                                  ? (next as "and" | "or")
                                  : part.connectors?.[position] ?? "or",
                              ),
                          })
                        }
                      />
                    </Field>
                  )}
                  <Field>
                    <Select
                      icon={referenceIcon(path)}
                      label={
                        part.kind === "reference"
                          ? "Reference"
                          : `Condition ${referenceIndex + 1}`
                      }
                      value={custom ? CUSTOM_PATH : path}
                      disabled={disabled}
                      onChange={(next) => {
                        setCustomPaths((current) => {
                          const rest = { ...current };
                          delete rest[key];
                          return next === CUSTOM_PATH
                            ? { ...rest, [key]: true }
                            : rest;
                        });
                        // Seed from the current selection so the user only
                        // appends the sub-path they need.
                        if (next === CUSTOM_PATH) {
                          if (path && !path.endsWith(".")) setPath(`${path}.`);
                        } else setPath(next);
                      }}
                      options={[
                        { value: "", label: "Select reference" },
                        ...references.map((reference) => ({
                          value: reference.path,
                          label: reference.label,
                        })),
                        { value: CUSTOM_PATH, label: "Custom path" },
                      ]}
                      action={
                        part.kind === "reference" && referenceIndex === 0 ? (
                          <ToolbarIconButton
                            aria-label="Default value"
                            title="Default value"
                            aria-pressed={part.fallback !== undefined}
                            icon={<PiArrowBendDownRight size={14} />}
                            size="xs"
                            variant="ghost"
                            rememberAction={false}
                            disabled={disabled}
                            onClick={() =>
                              update(index, {
                                fallback:
                                  part.fallback === undefined ? "" : undefined,
                              })
                            }
                          />
                        ) : undefined
                      }
                    />
                  </Field>
                  {part.kind === "conditional" && referenceIndex === 0 && (
                    <ConditionRows
                      conditions={part.conditions ?? []}
                      references={references}
                      disabled={disabled}
                      onChange={(conditions) => update(index, { conditions })}
                    />
                  )}
                  {custom && (
                    <Field>
                      <label>
                        Path
                        <input
                          aria-label="Custom reference path"
                          autoFocus
                          placeholder="steps.get_pr.result.login"
                          disabled={disabled}
                          value={path}
                          onChange={(event) => setPath(event.target.value)}
                        />
                      </label>
                    </Field>
                  )}
                </Fragment>
              );
            })}
          {part.kind === "reference" && (
            <>
              {part.fallback !== undefined && (
                <Field>
                  <label>
                    Fallback
                    <input
                      aria-label="Default value"
                      placeholder="Default value"
                      disabled={disabled}
                      value={part.fallback}
                      onChange={(event) =>
                        update(index, { fallback: event.target.value })
                      }
                    />
                  </label>
                </Field>
              )}
            </>
          )}
          {part.kind !== "reference" && (
            <Field>
              <label>
                Text
                <textarea
                  aria-label="Part text"
                  placeholder={
                    part.kind === "conditional"
                      ? 'Text shown when it matches, e.g. "Approved"'
                      : 'Text, e.g. "Hello, "'
                  }
                  disabled={disabled}
                  value={part.text}
                  onChange={(event) =>
                    update(index, { text: event.target.value })
                  }
                />
              </label>
            </Field>
          )}
        </fieldset>
      ))}
      {allowAddPart && (
      <div style={{ marginTop: -4 }}>
        <ToolbarIconButton
          aria-label="Add part"
          title="Add part"
          icon={<PiPlus size={14} />}
          size="xs"
          variant="ghost"
          rememberAction={false}
          disabled={disabled}
          onClick={() => onChange([...parts, runtimePart()])}
        />
      </div>
      )}
    </>
  );
}

/**
 * Runtime binding panel for one field. The field header owns the toggle, so
 * this renders only while open and hands edits back through `onSubmit`.
 */
export function RuntimeBindingEditor({
  label,
  value,
  references,
  disabled,
  open,
  onSubmit,
  onCancel,
}: {
  label: string;
  value: unknown;
  references: RuntimeReference[];
  disabled: boolean;
  open: boolean;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<RuntimeBindingValue>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError("");
    parseRuntimeBinding(typeof value === "string" ? value : "")
      .then((binding) => {
        if (!cancelled) setDraft(binding);
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(
            cause instanceof Error ? cause.message : "Unable to read binding.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [open, value]);
  if (!open) return null;
  return (
    <fieldset
      data-runtime-binding={label}
      aria-label={`Bind ${label}`}
      disabled={disabled}
      style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
    >
      {draft && (
        <>
          <Field>
            <Select
              label="Binding mode"
              value={draft.mode}
              disabled={disabled}
              onChange={(next) =>
                setDraft({
                  ...draft,
                  mode: next as RuntimeBindingValue["mode"],
                  parts: [runtimePart()],
                  conditions:
                    next === "condition" && draft.conditions.length === 0
                      ? [{ path: "", operator: "==", value: "", connector: "and" }]
                      : draft.conditions,
                })
              }
              options={Object.entries(MODES).map(([mode, title]) => ({
                value: mode,
                label: title,
              }))}
              action={
                <ToolbarIconButton
                  aria-label="Binding mode help"
                  title={MODE_HINTS[draft.mode]}
                  icon={<PiInfo size={14} />}
                  size="xs"
                  variant="ghost"
                  rememberAction={false}
                />
              }
            />
          </Field>
          {draft.mode === "json" ? (
            <>
              {draft.fields.map((field, index) => (
                <fieldset
                  data-output-field={index}
                  aria-label={`Output field ${index + 1}`}
                  key={index}
                  style={{
                    border: 0,
                    margin: 0,
                    padding: 0,
                    minWidth: 0,
                    borderTop:
                      index > 0
                        ? "1px solid color-mix(in srgb, currentColor 12%, transparent)"
                        : undefined,
                    paddingTop: index > 0 ? 12 : 0,
                  }}
                >
                  <Field>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        fontSize: 15,
                        marginBottom: 6,
                      }}
                    >
                      <span>Field name</span>
                      <ToolbarIconButton
                        aria-label="Remove output field"
                        title="Remove output field"
                        icon={<PiTrash size={14} />}
                        size="xs"
                        variant="ghost"
                        rememberAction={false}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            fields: draft.fields.filter(
                              (_, position) => position !== index,
                            ),
                          })
                        }
                      />
                    </div>
                    <input
                      aria-label="Output field name"
                      placeholder="Field name"
                      value={field.key}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          fields: draft.fields.map((entry, position) =>
                            position === index
                              ? { ...entry, key: event.target.value }
                              : entry,
                          ),
                        })
                      }
                    />
                  </Field>
                  <Parts
                    parts={field.parts}
                    references={references}
                    disabled={disabled}
                    allowAddPart={false}
                    onChange={(parts) =>
                      setDraft({
                        ...draft,
                        fields: draft.fields.map((entry, position) =>
                          position === index ? { ...entry, parts } : entry,
                        ),
                      })
                    }
                  />
                </fieldset>
              ))}
              <div style={{ marginTop: -4 }}>
                <ToolbarIconButton
                  aria-label="Add output field"
                  title="Add output field"
                  icon={<PiPlus size={14} />}
                  size="xs"
                  variant="ghost"
                  rememberAction={false}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      fields: [
                        ...draft.fields,
                        { key: "", parts: [runtimePart()] },
                      ],
                    })
                  }
                />
              </div>
            </>
          ) : (
            <Parts
              parts={draft.parts}
              references={references}
              disabled={disabled}
              onChange={(parts) => setDraft({ ...draft, parts })}
            />
          )}
          {draft.mode === "condition" && (
            <ConditionRows
              conditions={draft.conditions}
              references={references}
              disabled={disabled}
              onChange={(conditions) => setDraft({ ...draft, conditions })}
            />
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div
        data-binding-preview=""
        style={{
          borderTop: "1px solid color-mix(in srgb, currentColor 12%, transparent)",
          marginTop: 4,
          paddingTop: 8,
          fontSize: 13,
          opacity: 0.7,
        }}
      >
        Preview
      </div>
      <div
        style={{
          display: "flex",
          gap: 2,
          justifyContent: "flex-end",
          paddingTop: 8,
        }}
      >
        <ToolbarIconButton
          aria-label="Apply binding"
          title="Apply binding"
          icon={<PiCheck size={16} />}
          size="sm"
          variant="ghost"
          rememberAction={false}
          disabled={disabled || !draft}
          onClick={() => {
            if (!draft) return;
            try {
              onSubmit(serializeRuntimeBinding(draft, references));
              setError("");
            } catch (cause) {
              setError(
                cause instanceof Error
                  ? cause.message
                  : "Unable to apply binding.",
              );
            }
          }}
        />
        <ToolbarIconButton
          aria-label="Cancel binding"
          title="Cancel binding"
          icon={<PiX size={16} />}
          size="sm"
          variant="ghost"
          rememberAction={false}
          onClick={() => {
            setError("");
            onCancel();
          }}
        />
      </div>
    </fieldset>
  );
}
