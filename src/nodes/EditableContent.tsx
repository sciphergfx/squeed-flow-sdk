import { Box, HStack, Textarea } from "@chakra-ui/react";
import Markdown from "markdown-to-jsx/react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PiBracketsCurly, PiCode } from "react-icons/pi";
import {
  useFlowData,
  useFlowDiagramContext,
} from "../components/FlowDiagramContext";
import { ToolbarIconButton } from "../components/toolbarControls";
import { ToolbarScrollContainer } from "../components/ToolbarScrollContainer";
import { useStopPropagation } from "../hooks/useStopPropagation";
import { useCustomColors } from "../theme/useCustomColors";
import type { ContentFormat, NodeContent } from "../types";
import { ContentFullscreenButton, ContentPreview } from "./ContentPreview";
import { getColorVars } from "./objectViewTheme";

const CONTENT_LINE_HEIGHT = 1.55;

export function EditableContent({
  nodeId,
  content,
  color,
  format = "markdown",
  fillBody = false,
  autoHeight = false,
  previewControls = true,
  editOnMount = false,
  plainText = false,
  placeholder = "Write your content here",
  onChange,
  onEditEnd,
  onSubmit,
  onDraftChange,
}: {
  nodeId: string;
  content: NodeContent;
  color: string;
  format?: ContentFormat;
  fillBody?: boolean;
  autoHeight?: boolean;
  previewControls?: boolean;
  editOnMount?: boolean;
  plainText?: boolean;
  placeholder?: string;
  onChange?: (content: NodeContent) => void;
  onEditEnd?: () => void;
  onSubmit?: (content: string) => void;
  onDraftChange?: (content: string | undefined) => void;
}) {
  const { callbacks, config, readOnly, nodeGridOptions, colorMode, themeColor } =
    useFlowDiagramContext();
  const { background, border, colorInactive } = useCustomColors();
  const editable = !!config.editable && !readOnly;
  const directEditable =
    editable &&
    (!nodeGridOptions ||
      (fillBody && nodeGridOptions.fill && format === "markdown"));
  const { nodeById } = useFlowData();
  const sourceContent =
    format === "jsx" && !onChange
      ? (nodeById.get(nodeId)?.data.config?.contentSource ?? content)
      : content;
  const source =
    typeof sourceContent === "string"
      ? sourceContent
      : JSON.stringify(sourceContent, null, 2);
  const [editing, setEditing] = useState(editOnMount && editable);
  const [draft, setDraft] = useState(source);
  const [error, setError] = useState("");
  const [size, setSize] = useState<{ width: number; height: number }>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const committedRef = useRef(false);
  const wrapperRef = useStopPropagation<HTMLDivElement>(editing);
  const viewport = useRef<HTMLDivElement>(null);
  const fullscreenButton = useRef<HTMLButtonElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (format !== "markdown") return;
    const changed = () => {
      const active = document.fullscreenElement === viewport.current;
      setFullscreen(active);
      if (!active && document.fullscreenElement === null)
        fullscreenButton.current?.focus({ preventScroll: true });
    };
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, [format]);

  const toggleFullscreen = async () => {
    setError("");
    try {
      if (document.fullscreenElement === viewport.current)
        await document.exitFullscreen();
      else if (viewport.current?.requestFullscreen)
        await viewport.current.requestFullscreen();
      else throw new Error("Fullscreen is not supported in this browser.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to change fullscreen.");
    }
  };

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!editing || !input) return;
    input.style.height = "auto";
    input.style.height = `${Math.max(size?.height ?? 0, input.scrollHeight)}px`;
  }, [draft, editing, size]);

  useEffect(() => {
    if (!editable) {
      setEditing(false);
      onDraftChange?.(undefined);
    } else if (editing) {
      committedRef.current = false;
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    }
  }, [editing, editable, onDraftChange]);

  const startEditing = (element: HTMLElement, shiftKey = false) => {
    if (!editable || (nodeGridOptions && !directEditable && !shiftKey && !document.fullscreenElement)) return;
    setSize({ width: element.offsetWidth, height: element.offsetHeight });
    setDraft(source);
    onDraftChange?.(source);
    setError("");
    setEditing(true);
  };
  const commit = () => {
    if (committedRef.current || !editable) return;
    let next: NodeContent = draft;
    if (format === "jsx") {
      try {
        next = JSON.parse(draft);
        if (
          !Array.isArray(next) ||
          next.some(
            (component) =>
              !component ||
              typeof component !== "object" ||
              Array.isArray(component) ||
              (typeof component.type !== "string" &&
                typeof component.$contentRef !== "string"),
          )
        )
          throw new Error(
            "JSX content must be an array of components with a type.",
          );
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : "Invalid components array.",
        );
        return;
      }
    }
    committedRef.current = true;
    if (draft !== source) {
      if (onChange) onChange(next);
      else callbacks.onNodeContentChange?.(nodeId, next);
    }
    setEditing(false);
    onEditEnd?.();
  };

  const token = (value: string) => `var(--chakra-colors-${value.replace(".", "-")})`;
  const nodeBackground = getColorVars(nodeById.get(nodeId)?.data, themeColor, colorMode).hexbgColor;
  const editor = (
    <Textarea
      ref={inputRef}
      aria-label="Node content"
      placeholder={placeholder}
      value={draft}
      aria-invalid={!!error}
      onChange={(event) => {
        setDraft(event.target.value);
        onDraftChange?.(event.target.value);
      }}
      onPaste={(event) => {
        if (plainText && event.clipboardData.files.length) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onDrop={(event) => {
        if (!plainText) return;
        event.stopPropagation();
        if (event.dataTransfer.files.length) event.preventDefault();
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing) return;
        if (
          onSubmit &&
          format === "markdown" &&
          event.key === "Enter" &&
          !event.shiftKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        ) {
          event.preventDefault();
          if (!event.repeat && !committedRef.current && draft.trim()) {
            flushSync(commit);
            onSubmit(draft);
          }
          return;
        }
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          commit();
          if (onSubmit && format === "markdown" && !event.repeat && draft.trim()) onSubmit(draft);
        }
        if (event.key === "Escape") {
          committedRef.current = true;
          setEditing(false);
          onDraftChange?.(undefined);
          onEditEnd?.();
        }
      }}
      color={color}
      fontFamily="inherit"
      fontSize="inherit"
      lineHeight={CONTENT_LINE_HEIGHT}
      overflowWrap="anywhere"
      whiteSpace="pre-wrap"
      rows={1}
      bg="transparent"
      display="block"
      style={{ border: 0, outline: "none", boxShadow: "none" }}
      _focus={{ border: 0, outline: "none", boxShadow: "none" }}
      _focusVisible={{ border: 0, outline: "none", boxShadow: "none" }}
      p={0}
      w="100%"
      h="100%"
      minW={0}
      minH={0}
      resize="none"
    />
  );

  if (format === "markdown") {
    const editingNow = editing && editable;
    return (
      <Box
        ref={(element: HTMLDivElement | null) => {
          viewport.current = element;
          wrapperRef.current = element;
        }}
        data-flow-content=""
        position="relative"
        color={color}
        opacity={content ? undefined : 0.6}
        w="100%"
        minH="1.2em"
        whiteSpace="normal"
        lineHeight={CONTENT_LINE_HEIGHT}
        overflowWrap="anywhere"
        cursor={directEditable ? "text" : undefined}
        tabIndex={directEditable ? 0 : undefined}
        outline="none"
        _focusVisible={{ outline: "none", boxShadow: "none" }}
        css={{
          "& > :first-of-type, & > [data-flow-content-toolbar] + :first-of-type": { marginTop: 0 },
          "& > :last-of-type": { marginBottom: 0 },
          "& h1, & h2, & h3, & h4, & h5, & h6": {
            fontWeight: 700,
            lineHeight: 1.2,
            margin: "1em 0 0.45em",
          },
          "& h1": { fontSize: "1.5em" },
          "& h2": { fontSize: "1.3em" },
          "& h3": { fontSize: "1.1em" },
          "& p": { margin: "0.65em 0", whiteSpace: "pre-wrap" },
          "& ul, & ol": { margin: "0.65em 0", paddingInlineStart: "1.6em" },
          "& ul": { listStyleType: "disc" },
          "& ol": { listStyleType: "decimal" },
          "& li": {
            display: "list-item",
            margin: "0.3em 0",
            paddingInlineStart: "0.15em",
          },
          "& li > ul, & li > ol": { margin: "0.25em 0" },
          "& li > p": { margin: 0 },
          "& a": { color: "inherit", textDecoration: "underline" },
          "& code": { fontFamily: "monospace", fontSize: "0.85em" },
          "& :not(pre) > code": {
            background: "color-mix(in srgb, currentColor 10%, transparent)",
            padding: "0.1em 0.25em",
            borderRadius: "0.2em",
          },
          "& pre": {
            margin: "0.75em 0",
            padding: "0.75em",
            background: "color-mix(in srgb, currentColor 8%, transparent)",
            border: 0,
            borderRadius: "6px",
            maxWidth: "100%",
            overflowX: "auto",
            whiteSpace: "pre",
            overflowWrap: "normal",
            lineHeight: 1.5,
          },
          "& pre code": {
            background: "transparent",
            padding: 0,
            whiteSpace: "inherit",
          },
          "& strong": { fontWeight: 700 },
          "& em": { fontStyle: "italic" },
          "& blockquote": {
            margin: "0.4em 0",
            borderInlineStart: "0.1em solid currentColor",
            paddingInlineStart: "0.6em",
          },
          "& table": {
            width: "100%",
            tableLayout: "fixed",
            borderCollapse: "collapse",
            margin: "0.4em 0",
          },
          "& th, & td": {
            border: "1px solid currentColor",
            padding: "0.2em 0.3em",
            textAlign: "left",
          },
          "& th": { fontWeight: 700 },
          "& img": { maxWidth: "100%", height: "auto" },
          "&:fullscreen, &[data-emulated-fullscreen]": {
            width: "100vw",
            height: "100dvh",
            maxWidth: "none",
            maxHeight: "none",
            padding: "24px",
            overflow: "auto",
            background: nodeBackground,
          },
          "&:not(:fullscreen):hover > [data-flow-content-toolbar], &:not(:fullscreen):focus-within > [data-flow-content-toolbar]":
            { opacity: 1, pointerEvents: "auto" },
          "@media (hover: none)": {
            "& > [data-flow-content-toolbar]": { opacity: 1, pointerEvents: "auto" },
          },
        }}
        onClick={(event) => {
          if (
            editingNow ||
            !editable ||
            (nodeGridOptions && !directEditable && !event.shiftKey && !document.fullscreenElement) ||
            (event.target instanceof Element &&
              event.target.closest("a, button, input, textarea"))
          )
            return;
          event.stopPropagation();
          startEditing(event.currentTarget, event.shiftKey);
        }}
        onDoubleClick={(event) => {
          if (editingNow) return;
          event.stopPropagation();
          startEditing(event.currentTarget, event.shiftKey);
        }}
        onKeyDown={(event) => {
          if (
            !editingNow &&
            editable &&
            (directEditable || event.shiftKey) &&
            event.key === "Enter" &&
            event.target === event.currentTarget
          ) {
            event.preventDefault();
            event.stopPropagation();
            startEditing(event.currentTarget, event.shiftKey);
          }
        }}
      >
        {previewControls && !editingNow && (
          <Box
            role="toolbar"
            aria-label="Content controls"
            data-flow-content-toolbar=""
            position="absolute"
            top="8px"
            right="8px"
            zIndex={1}
            w="max-content"
            maxW="calc(100% - 16px)"
            opacity={fullscreen ? 1 : 0}
            pointerEvents={fullscreen ? "auto" : "none"}
          >
            <ToolbarScrollContainer
              background={background}
              border={colorMode === "dark" ? border : "gray.300"}
            >
              <HStack
                px="8px"
                gap="8px"
                h="100%"
                w="max-content"
                css={{ "& button > svg": { width: "20px", height: "20px", minWidth: "20px", minHeight: "20px", flexShrink: 0 } }}
              >
                {editable && (
                  <ToolbarIconButton
                    data-flow-content-edit=""
                    aria-label="Edit content source"
                    title="Edit content source"
                    icon={<PiCode size={20} />}
                    size="sm"
                    variant="plain"
                    bg="transparent"
                    color={colorInactive}
                    borderRadius="30px"
                    w="32px"
                    h="32px"
                    minW="32px"
                    p={0}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (viewport.current) startEditing(viewport.current);
                    }}
                  />
                )}
                {nodeId && String(format) === "jsx" && !fullscreen && (
                  <ToolbarIconButton
                    aria-label="Edit element"
                    title="Edit element"
                    icon={<PiBracketsCurly size={20} />}
                    size="sm"
                    variant="plain"
                    bg="transparent"
                    color={colorInactive}
                    borderRadius="30px"
                    w="32px"
                    h="32px"
                    minW="32px"
                    p={0}
                    onClick={(event) => {
                      event.stopPropagation();
                      callbacks.onNodeHoverAction?.("edit-element", nodeId, nodeById.get(nodeId)?.data);
                    }}
                  />
                )}
                <ContentFullscreenButton
                  ref={fullscreenButton}
                  fullscreen={fullscreen}
                  onClick={(event) => {
                    event.stopPropagation();
                    void toggleFullscreen();
                  }}
                />
              </HStack>
            </ToolbarScrollContainer>
          </Box>
        )}
        {editingNow ? (
          <>
            <div ref={wrapperRef} style={{ width: plainText ? "100%" : size?.width, minHeight: size?.height, maxWidth: "100%" }}>
              {editor}
            </div>
            {error && (
              <Box role="alert" fontSize="14px" color="red.500">
                {error}
              </Box>
            )}
          </>
        ) : plainText ? (
          <Box whiteSpace="pre-wrap" minH="100%">
            {source || (editable ? placeholder : "")}
          </Box>
        ) : (
          <Markdown
            options={{
              forceBlock: true,
              wrapper: Fragment,
              disableParsingRawHTML: true,
              overrides: {
                a: { props: { target: "_blank", rel: "noopener noreferrer" } },
                img: { props: { loading: "lazy", referrerPolicy: "no-referrer" } },
              },
            }}
          >
            {source || (config.editable && !readOnly ? placeholder : "")}
          </Markdown>
        )}
      </Box>
    );
  }

  if (!editing || !editable)
    return (
      <Box
        ref={wrapperRef}
        w="100%"
        h={!previewControls && !autoHeight ? "100%" : undefined}
        position="relative"
        data-flow-content=""
      >
        <ContentPreview
          nodeId={nodeId}
          content={content}
          format={format}
          placeholder={placeholder}
          controls={previewControls}
          autoHeight={autoHeight && !nodeGridOptions?.fill}
          onEdit={
            directEditable
              ? () => {
                  if (wrapperRef.current) startEditing(wrapperRef.current);
                }
              : undefined
          }
        />
      </Box>
    );

  return (
    <div
      ref={wrapperRef}
      style={{
        width: plainText ? "100%" : size?.width,
        minHeight: size?.height,
        maxWidth: "100%",
      }}
    >
      {editor}
      {error && (
        <Box role="alert" fontSize="14px" color="red.500">
          {error}
        </Box>
      )}
    </div>
  );
}
