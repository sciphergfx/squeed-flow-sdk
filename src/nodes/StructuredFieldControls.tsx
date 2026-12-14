import { startCase } from "lodash";
import { Fragment, useContext, useState } from "react";
import {
  PiArrowDown,
  PiArrowUp,
  PiBracketsCurly,
  PiListNumbers,
  PiLink,
  PiMagnifyingGlass,
  PiPlus,
  PiTrash,
} from "react-icons/pi";
import { useFlowDiagramContext } from "../components/FlowDiagramContext";
import {
  ToolbarIconButton,
  ToolbarSelect,
} from "../components/toolbarControls";
import { getNode } from "../core/document";
import type { ContractType } from "../core/workflowContract";
import {
  emptyValue,
  structuredTypeOptions,
  valueType,
} from "../utils/structuredForms";
import { FormDocumentContext } from "./NodeForm";
import { RuntimeBindingEditor } from "./RuntimeBindingEditor";

/** Map entries rendered as inline name/value rows with an add button. */
function KeyValueRows({
  label,
  address,
  value,
  change,
  open,
  disabled,
}: {
  label: string;
  address: string;
  value: unknown;
  change: (address: string, next: unknown) => void;
  open?: (address: string) => void;
  disabled: boolean;
}) {
  const [key, setKey] = useState("");
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [bindingEntry, setBindingEntry] = useState<string | null>(null);
  const { references } = useContext(FormDocumentContext);
  const entries =
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.entries(value as Record<string, unknown>)
      : [];
  const add = () => {
    if (!key || key.includes(".") || entries.some(([entry]) => entry === key))
      return;
    // Scalar/absent containers (e.g. `false`) must become an object first.
    const isObject = value !== null && typeof value === "object" && !Array.isArray(value);
    change(
      isObject ? `${address}.${key}` : address,
      isObject ? draft : { [key]: draft },
    );
    setKey("");
    setDraft("");
    setAdding(false);
  };
  return (
    <div data-structured-slot={address} style={{ display: "grid", gap: 6, minWidth: 0 }}>
      <span style={{ display: "block", marginTop: 8, marginBottom: 6, fontSize: 15, fontWeight: "normal" }}>{startCase(label)}</span>
      {entries.map(([entry, item]) => (
        <Fragment key={entry}>
        <div style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}>
          <span style={{ flex: "0 1 40%", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
            {entry}
          </span>
          <input
            aria-label={`${startCase(label)} ${entry}`}
            value={
              typeof item === "string"
                ? item
                : item === undefined || item === null
                  ? ""
                  : JSON.stringify(item)
            }
            disabled={disabled}
            onChange={(event) => change(`${address}.${entry}`, event.target.value)}
          />
          {open && item && typeof item === "object" && (
            <ToolbarIconButton
              aria-label={`Edit ${startCase(label)} ${entry}`}
              icon={<PiMagnifyingGlass size={18} />}
              size="sm"
              variant="ghost"
              disabled={disabled}
              onClick={() => open(`${address}.${entry}`)}
            />
          )}
          {!!references?.length && (
            <ToolbarIconButton
              aria-label={`Bind ${startCase(label)} ${entry}`}
              title={`Bind ${startCase(label)} ${entry}`}
              icon={<PiLink size={18} />}
              size="sm"
              variant="ghost"
              aria-pressed={bindingEntry === entry}
              disabled={disabled}
              onClick={() => setBindingEntry((current) => (current === entry ? null : entry))}
            />
          )}
          <ToolbarIconButton
            aria-label={`Remove ${startCase(label)} ${entry}`}
            icon={<PiTrash size={18} />}
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => change(`${address}.${entry}`, undefined)}
          />
        </div>
        {bindingEntry === entry && !!references?.length && (
          <RuntimeBindingEditor
            label={`${startCase(label)} ${entry}`}
            value={typeof item === "string" ? item : ""}
            references={references}
            disabled={disabled}
            open
            onSubmit={(next) => {
              change(`${address}.${entry}`, next);
              setBindingEntry(null);
            }}
            onCancel={() => setBindingEntry(null)}
            onPreview={() => {}}
          />
        )}
        </Fragment>
      ))}
      {adding ? (
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <input
          aria-label={`New ${startCase(label)} property`}
          placeholder="Property name"
          value={key}
          disabled={disabled}
          onChange={(event) => setKey(event.target.value)}
        />
        <input
          aria-label={`New ${startCase(label)} value`}
          placeholder="Value"
          value={draft}
          disabled={disabled}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") add();
          }}
        />
        <ToolbarIconButton
          aria-label={`Add ${startCase(label)} property`}
          icon={<PiPlus size={20} />}
          size="sm"
          variant="ghost"
          disabled={disabled || !key}
          onClick={add}
        />
      </div>
      ) : (
        <ToolbarIconButton
          aria-label={`Add ${startCase(label)} property`}
          icon={<PiPlus size={20} />}
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={() => setAdding(true)}
        />
      )}
    </div>
  );
}

export function StructuredFieldControls({
  nodeAddress,
  field,
  skip,
  onOpen,
}: {
  nodeAddress: string;
  /** Render only this field's slot (used to place slots in the form order). */
  field?: string;
  /** Fields rendered by their own form row, skipped here. */
  skip?: string[];
  onOpen?: (nodeAddress: string) => void;
}) {
  const { structured, data, callbacks, editable, onFieldCreate } =
    useContext(FormDocumentContext);
  const diagram = useFlowDiagramContext();
  const [key, setKey] = useState("");
  const [kind, setKind] = useState("0");
  const [error, setError] = useState("");
  const descriptor = structured?.containers.get(nodeAddress);
  if (!descriptor || !data || !structured) return null;
  const disabled =
    diagram.readOnly || diagram.config.editable === false || !editable;
  const value = getNode(data, descriptor.address);
  const typeOptions = structuredTypeOptions(descriptor.declared);
  const entryType =
    descriptor.type.kind === "array"
      ? descriptor.type.items
      : descriptor.type.kind === "object"
        ? descriptor.type.additionalProperties
        : undefined;
  const entryOptions = entryType ? structuredTypeOptions(entryType) : [];
  const uploadChoices =
    !!onFieldCreate &&
    descriptor.type.kind === "object" &&
    entryType?.kind === "json";
  const typeLabel = (type: ContractType) =>
    type.kind === "literal"
      ? String(type.value)
      : type.kind === "string"
        ? "Text"
        : startCase(type.kind);
  const slots = [...structured.slots.values()].filter(
    (slot) =>
      slot.owner === nodeAddress &&
      (field ? slot.field === field : !skip?.includes(slot.field)),
  );
  // Dictionary add-row belongs to the container, never to a single field slot.
  const dictionary =
    !field &&
    descriptor.type.kind === "object" &&
    !!descriptor.type.additionalProperties;
  if (!slots.length && !dictionary) return null;
  const change = (address: string, next: unknown) =>
    callbacks.onFormChange?.({
      data,
      nodeAddress: descriptor.address,
      address,
      previousValue: getNode(data, address),
      value: next,
    });
  const focus = (id: string) => {
    diagram.setSelectedNodeIds([id]);
    diagram.engineRef.current?.focusNode(id, 90, false);
  };
  const move = (index: number, offset: number) => {
    if (!Array.isArray(value)) return;
    const next = [...value];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    change(descriptor.address, next);
  };
  const add = () => {
    const type = entryOptions[Number(kind)] ?? entryOptions[0];
    if (!type) return;
    if (descriptor.type.kind === "array") {
      change(descriptor.address, [
        ...(Array.isArray(value) ? value : []),
        emptyValue(type),
      ]);
    } else {
      if (
        !key ||
        key.includes(".") ||
        key.startsWith("$") ||
        ["__proto__", "constructor", "prototype"].includes(key)
      ) {
        setError("Choose a property name without dots or reserved prefixes.");
        return;
      }
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        setError("Property already exists.");
        return;
      }
      if (uploadChoices && (kind === "file" || kind === "files")) {
        onFieldCreate?.(
          {
            data,
            nodeAddress: descriptor.address,
            address: `${descriptor.address}.${key}`,
            previousValue: undefined,
            value: kind === "files" ? [] : "",
          },
          { $control: "upload" },
        );
      } else {
        // Scalar/absent containers (e.g. `false`) must become an object first.
        const isObject =
          value !== null && typeof value === "object" && !Array.isArray(value);
        change(
          isObject ? `${descriptor.address}.${key}` : descriptor.address,
          isObject ? emptyValue(type) : { [key]: emptyValue(type) },
        );
      }
      setKey("");
      setError("");
    }
  };
  const array = descriptor.type.kind === "array";
  return (
    <div
      data-structured-controls=""
      style={{ display: "grid", gap: 8, minWidth: 0 }}
    >
      {typeOptions.length > 1 && (
        <label style={{ display: "grid", gap: 8, minWidth: 0 }}>
          Value type
          <span data-form-select="" style={{ display: "block" }}>
            <ToolbarSelect
              aria-label="Value type"
              disabled={disabled}
              value={String(
                typeOptions.findIndex(
                  (type) =>
                    valueType(type, value).kind === descriptor.type.kind,
                ),
              )}
              onValueChange={(next) =>
                change(
                  descriptor.address,
                  emptyValue(typeOptions[Number(next)]),
                )
              }
            >
              {typeOptions.map((type, index) => (
                <option key={index} value={index}>
                  {typeLabel(type)}
                </option>
              ))}
            </ToolbarSelect>
          </span>
        </label>
      )}
      {slots.map((slot, index) => {
        const current = getNode(data, slot.address);
        const slotContainer = structured.containers.get(slot.nodeId);
        const dictionarySlot =
          slot.type.kind === "object" && !!slot.type.additionalProperties;
        if (dictionarySlot || (slot.present && slotContainer?.type.kind === "object" && slotContainer.type.additionalProperties)) {
          return (
            <KeyValueRows
              key={slot.address}
              label={slot.label}
              address={slot.address}
              value={current}
              change={change}
              open={
                onOpen
                  ? (childAddress) => {
                      const owner = [...structured.containers.entries()].find(
                        ([, entry]) => entry.address === childAddress,
                      )?.[0];
                      if (owner) onOpen(owner);
                    }
                  : undefined
              }
              disabled={disabled}
            />
          );
        }
        const preview =
          current === undefined || current === null
            ? ""
            : typeof current === "object"
              ? JSON.stringify(current)
              : String(current);
        return (
        <div
          key={slot.address}
          data-structured-slot={slot.address}
          style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}
        >
          {slot.type.kind === "array" ? (
            <PiListNumbers size={20} />
          ) : (
            <PiBracketsCurly size={20} />
          )}
          <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
            <span style={{ display: "block" }}>{startCase(slot.label)}</span>
            {preview && (
              <span
                title={preview}
                style={{ display: "block", fontSize: 12, opacity: 0.6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {preview.length > 80 ? `${preview.slice(0, 80)}…` : preview}
              </span>
            )}
          </span>
          <ToolbarIconButton
            aria-label={`${slot.present ? (onOpen ? "Edit" : "Focus") : "Create"} ${startCase(slot.label)}`}
            title={`${slot.present ? (onOpen ? "Edit" : "Focus") : "Create"} ${startCase(slot.label)}`}
            icon={
              slot.present ? (
                <PiMagnifyingGlass size={18} />
              ) : (
                <PiPlus size={18} />
              )
            }
            size="sm"
            variant="ghost"
            disabled={disabled && !slot.present}
            onClick={(event) => {
              if (slot.present) {
                if (onOpen) onOpen(slot.nodeId);
                else {
                  event.currentTarget.closest("dialog")?.close();
                  focus(slot.nodeId);
                }
              } else change(slot.address, emptyValue(slot.type));
            }}
          />
          {array && (
            <>
              <ToolbarIconButton
                aria-label={`Move item ${index + 1} up`}
                icon={<PiArrowUp size={18} />}
                size="sm"
                variant="ghost"
                disabled={disabled || index === 0}
                onClick={() => move(index, -1)}
              />
              <ToolbarIconButton
                aria-label={`Move item ${index + 1} down`}
                icon={<PiArrowDown size={18} />}
                size="sm"
                variant="ghost"
                disabled={disabled || index === slots.length - 1}
                onClick={() => move(index, 1)}
              />
            </>
          )}
          {slot.present && (
            <ToolbarIconButton
              aria-label={`Remove ${startCase(slot.label)}`}
              icon={<PiTrash size={18} />}
              size="sm"
              variant="ghost"
              disabled={disabled}
              onClick={() =>
                array
                  ? change(
                      descriptor.address,
                      value.filter(
                        (_: unknown, item: number) => item !== index,
                      ),
                    )
                  : change(slot.address, undefined)
              }
            />
          )}
        </div>
        );
      })}
      {slots.length > 0 && (
        <div
          style={{
            borderBottom: "1px solid color-mix(in srgb, currentColor 12%, transparent)",
            margin: "10px 0",
          }}
        />
      )}
      {(array || dictionary) && (
        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "end",
          }}
        >
          {dictionary && (
            <label
              style={{
                flex: "1 1 120px",
                minWidth: 0,
                display: "grid",
                gap: 8,
              }}
            >
              Property name
              <input
                aria-label="Property name"
                placeholder="Required"
                value={key}
                disabled={disabled}
                onChange={(event) => setKey(event.target.value)}
              />
            </label>
          )}
          {entryOptions.length > 1 && (
            <label
              style={{
                flex: "1 1 100px",
                minWidth: 0,
                display: "grid",
                gap: 8,
              }}
            >
              Type
              <span data-form-select="" style={{ display: "block" }}>
                <ToolbarSelect
                  aria-label="Type"
                  value={kind}
                  disabled={disabled}
                  onValueChange={setKind}
                >
                  {entryOptions.map((type, index) => (
                    <option key={index} value={index}>
                      {typeLabel(type)}
                    </option>
                  ))}
                  {uploadChoices && <option value="file">File</option>}
                  {uploadChoices && <option value="files">Files</option>}
                </ToolbarSelect>
              </span>
            </label>
          )}
          <span
            style={{
              display: "flex",
              alignItems: "center",
              flexShrink: 0,
              ...(dictionary || entryOptions.length > 1
                ? {
                    height: "calc(1.4em + 20px)",
                    fontSize: 15,
                    marginBottom: 6,
                  }
                : {}),
            }}
          >
            <ToolbarIconButton
              aria-label={array ? "Add item" : "Add property"}
              icon={<PiPlus size={20} />}
              size="sm"
              variant="ghost"
              disabled={disabled}
              onClick={add}
            />
          </span>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
