import { Box, Button, HStack, Text } from "@chakra-ui/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PiCaretLeft, PiCaretRight, PiCode, PiDotsSix, PiFileImage, PiFilePdf, PiImage } from "react-icons/pi";
import {
  useFlowData,
  useFlowDiagramContext,
} from "../components/FlowDiagramContext";
import { CommitInput } from "../components/SelectionToolbar";
import {
  ToolbarDivider,
  ToolbarIconButton,
  ToolbarTooltip,
} from "../components/toolbarControls";
import { ToolbarScrollContainer } from "../components/ToolbarScrollContainer";
import { useEdgeProximity } from "../hooks/useEdgeProximity";
import { getChakraColorHex } from "../theme/colorUtils";
import { useCustomColors } from "../theme/useCustomColors";
import type { ContentFormat } from "../types";
import { downloadImage } from "../utils/exportImage";
import { PiGlobe } from "react-icons/pi";
import { EditableContent } from "./EditableContent";

export function ContentPreviewGallery({ nodeId }: { nodeId: string }) {
  const { nodeById } = useFlowData();
  const {
    callbacks,
    config,
    readOnly,
    colorMode,
    isPerformanceMode,
    themeColor,
    setSelectedNodeIds,
  } = useFlowDiagramContext();
  const { background, border, colorInactive, colorText } =
    useCustomColors();
  const nodes = [...nodeById.values()].filter(
    ({ data }) =>
      data.type !== "grid" &&
      !data.config?.parentContainer &&
      (data.config?.contentFormat === "jsx" || data.config?.contentFormat === "html") &&
      (typeof data.config?.content === "string" ||
        Array.isArray(data.config?.content)),
  );
  const [selectedId, setSelectedId] = useState(nodeId);
  // Dragging moves the toolbar off the page header it covers.
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const dragFrom = useRef<{ x: number; y: number; dx: number; dy: number } | undefined>(undefined);
  const [editingId, setEditingId] = useState<string>();
  const [elementEdit, setElementEdit] = useState(false);
  const picked = useRef(new Set<string>());
  const [all, setAll] = useState(false);
  const toolbar = useRef<HTMLDivElement>(null);
  const nearToolbar = useEdgeProximity({
    edge: "top",
    enabled: true,
    bounds: toolbar,
    inside: [toolbar],
    threshold: 90,
  });
  const slide = useRef<HTMLDivElement>(null);
  const pages = useRef(new Map<string, HTMLElement>());
  const direction = useRef(1);
  const active =
    nodes.find((node) => node.data.id === selectedId) ??
    nodes.find((node) => node.data.id === nodeId) ??
    nodes[0];
  const index = nodes.indexOf(active);
  const editable = !!config.editable && !readOnly;
  const editing = editable && !!active && editingId === active.data.id;
  useEffect(() => {
    if (!editable || (editingId && editingId !== active?.data.id)) {
      setEditingId(undefined);
      setElementEdit(false);
    }
  }, [editable, editingId, active?.data.id]);
  const dimension = (value: unknown) => {
    if (typeof value === "number")
      return value > 0 && Number.isFinite(value) ? String(value) : "";
    return typeof value === "string" && /^\d+(\.\d+)?px$/.test(value)
      ? String(parseFloat(value))
      : "";
  };
  const width = dimension(active?.data.viewProps?.width);
  const height = dimension(active?.data.viewProps?.height);
  useLayoutEffect(() => {
    const element = slide.current;
    if (
      !element ||
      config.disableAnimations ||
      isPerformanceMode ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const animation = element.animate(
      {
        transform: [`translateX(${direction.current * 100}%)`, "translateX(0)"],
      },
      { duration: 240, easing: "ease-out", id: "flow-content-slide" },
    );
    return () => animation.cancel();
  }, [active?.data.id, config.disableAnimations, isPerformanceMode]);
  // Outlines and the node toolbar both follow the picked elements.
  const syncPicked = () => {
    let text: string | undefined;
    slide.current
      ?.querySelectorAll<HTMLElement>("[data-component-key]")
      .forEach((node) => {
        const id = node.getAttribute("data-component-key");
        const activePick = elementEdit && !!id && picked.current.has(id);
        if (!activePick) {
          node.removeAttribute("data-content-preview-element");
          return;
        }
        node.setAttribute("data-content-preview-element", "");
        if (picked.current.size === 1 && !node.children.length)
          text = node.textContent?.trim();
      });
    sessionStorage.setItem(
      "squeed:element-pick",
      JSON.stringify({
        nodeId: active?.data.id,
        keys: [...picked.current],
      }),
    );
    document.dispatchEvent(
      new CustomEvent("squeed:content-picked", {
        detail: { text, count: elementEdit ? picked.current.size : 0 },
      }),
    );
  };
  useEffect(() => {
    picked.current.clear();
    syncPicked();
  }, [elementEdit, active?.data.id]);
  // Content edits re-render element nodes; restore outlines without dropping picks.
  useEffect(() => {
    syncPicked();
  }, [active?.data.config.content]);
  const navigate = (offset: number) => {
    const next = nodes[index + offset];
    if (!next) return;
    direction.current = offset;
    setSelectedId(next.data.id);
  };
  if (!active)
    return (
      <Box role="status" p={4}>
        No HTML or JSX content available.
      </Box>
    );
  return (
    <Box
      data-content-gallery=""
      position="relative"
      h="100%"
      display="flex"
      flexDirection="column"
      minH={0}
      color={colorText}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <Box
        ref={toolbar}
        role="toolbar"
        aria-label="Preview controls"
        position="absolute"
        top={`${8 + drag.y}px`}
        left={`${8 + drag.x}px`}
        w="max-content"
        maxW="calc(100% - 76px)"
        zIndex={2}
        css={{
          "@media (hover: hover) and (pointer: fine)": {
            opacity: nearToolbar ? 1 : 0,
          },
          "&:hover, &:focus-within": { opacity: 1 },
        }}
      >
        <ToolbarScrollContainer
          background={background}
          border={colorMode === "dark" ? border : "gray.300"}
        >
          <HStack px={2} gap={2} width="max-content" height="100%">
            <Box
              as="span"
              aria-label="Move toolbar"
              role="button"
              tabIndex={-1}
              display="flex"
              alignItems="center"
              cursor={dragFrom.current ? "grabbing" : "grab"}
              color={colorInactive}
              onPointerDown={(event: React.PointerEvent) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                dragFrom.current = { x: event.clientX, y: event.clientY, dx: drag.x, dy: drag.y };
              }}
              onPointerMove={(event: React.PointerEvent) => {
                const from = dragFrom.current;
                if (!from) return;
                setDrag({ x: from.dx + event.clientX - from.x, y: from.dy + event.clientY - from.y });
              }}
              onPointerUp={() => {
                dragFrom.current = undefined;
              }}
            >
              <PiDotsSix size={20} aria-hidden="true" />
            </Box>
            <ToolbarTooltip label="Previous content">
              <ToolbarIconButton
                data-flow-content-navigation=""
                aria-label="Previous content"
                icon={<PiCaretLeft size={20} />}
                disabled={editing || index <= 0}
                onClick={() => navigate(-1)}
                rememberAction={false}
                size="sm"
                variant="ghost"
              />
            </ToolbarTooltip>
            <Text
              aria-live="polite"
              fontSize="12px"
              minW="42px"
              textAlign="center"
            >
              {index + 1} / {nodes.length}
            </Text>
            <ToolbarTooltip label="Next content">
              <ToolbarIconButton
                data-flow-content-navigation=""
                aria-label="Next content"
                icon={<PiCaretRight size={20} />}
                disabled={editing || index >= nodes.length - 1}
                onClick={() => navigate(1)}
                rememberAction={false}
                size="sm"
                variant="ghost"
              />
            </ToolbarTooltip>
            <ToolbarDivider />
            {[
              { kind: "png", label: "Download PNG", icon: PiImage },
              { kind: "jpg", label: "Download JPG", icon: PiFileImage },
              ...(callbacks.onContentPdf
                ? [{ kind: "pdf", label: "Download PDF", icon: PiFilePdf }]
                : []),
            ].map(({ kind, label, icon: Icon }) => (
              <ToolbarTooltip key={kind} label={label}>
                <ToolbarIconButton
                  aria-label={label}
                  icon={<Icon size={20} />}
                  onClick={() => {
                    const targets = all
                      ? nodes
                          .map((node) => pages.current.get(node.data.id))
                          .filter((element): element is HTMLElement => !!element)
                      : slide.current
                        ? [slide.current]
                        : [];
                    const filename = active.data.label || "content";
                    if (kind === "pdf")
                      void callbacks.onContentPdf?.(targets, filename);
                    else void downloadImage(targets, kind as "png" | "jpg", filename);
                  }}
                  rememberAction={false}
                  size="sm"
                  variant="ghost"
                  color={colorInactive}
                />
              </ToolbarTooltip>
            ))}
            <ToolbarTooltip label="Select every page">
              <Button
                aria-label="Select every page"
                aria-pressed={all}
                variant="ghost"
                px={3}
                py={1}
                minHeight="32px"
                borderRadius="24px"
                fontSize="14px"
                fontWeight="normal"
                color={all ? themeColor : colorInactive}
                bg={
                  all
                    ? "color-mix(in srgb, currentColor 12%, transparent)"
                    : "transparent"
                }
                onClick={() => setAll(!all)}
              >
                {all ? `Select All (${nodes.length})` : "Select All"}
              </Button>
            </ToolbarTooltip>
            <ToolbarDivider />
            {(["width", "height"] as const).map((axis) => (
              <Box
                key={`${active.data.id}:${axis}`}
                as="label"
                display="flex"
                alignItems="center"
                gap={1}
                fontSize="12px"
                opacity={editable ? 1 : 0.5}
              >
                {axis === "width" ? "W" : "H"}
                <CommitInput
                  value={axis === "width" ? width : height}
                  placeholder="Auto"
                  ariaLabel={`Content ${axis}`}
                  type="number"
                  min={1}
                  width="72px"
                  disabled={
                    !editable || !callbacks.onNodeDimensionChange
                  }
                  onCommit={(value) => {
                    if (editable)
                      callbacks.onNodeDimensionChange?.(
                        active.data.id,
                        axis,
                        value === "" ? undefined : Number(value),
                      );
                  }}
                />
              </Box>
            ))}

            {callbacks.onContentShare && (
              <ToolbarTooltip label="Share site">
                <ToolbarIconButton
                  aria-label="Share site"
                  icon={<PiGlobe size={20} />}
                  onClick={() => callbacks.onContentShare?.(active.data.id)}
                  rememberAction={false}
                  size="sm"
                  variant="ghost"
                  color={colorInactive}
                />
              </ToolbarTooltip>
            )}
            {editable && (
              <ToolbarTooltip label="Edit content source">
                <ToolbarIconButton
                  aria-label="Edit content source"
                  icon={<PiCode size={20} />}
                  disabled={editing}
                  onClick={() => {
                    setElementEdit(false);
                    setEditingId(active.data.id);
                  }}
                  rememberAction={false}
                  size="sm"
                  variant="ghost"
                />
              </ToolbarTooltip>
            )}
            {editable && (
              <ToolbarTooltip label="Edit elements">
                <ToolbarIconButton
                  aria-label="Edit elements"
                  aria-pressed={elementEdit}
                  icon={<PiCode size={20} />}
                  onClick={() => setElementEdit(!elementEdit)}
                  rememberAction={false}
                  size="sm"
                  variant="ghost"
                  color={elementEdit ? themeColor : colorInactive}
                />
              </ToolbarTooltip>
            )}
          </HStack>
        </ToolbarScrollContainer>
      </Box>
      <Box
        flex={1}
        minH={0}
        overflow="auto"
        position="relative"
        data-content-slide-viewport=""
      >
        <Box
          ref={slide}
          key={active.data.id}
          data-content-slide={active.data.id}
          data-element-edit={elementEdit ? "" : undefined}
          onClickCapture={(event) => {
            if (!elementEdit) return;
            const target = (event.target as Element).closest<HTMLElement>(
              "[data-component-key]",
            );
            const key = target?.getAttribute("data-component-key");
            if (!target || !key) return;
            event.stopPropagation();
            if (!event.shiftKey) {
              const sole = picked.current.size === 1 && picked.current.has(key);
              picked.current.clear();
              if (!sole) picked.current.add(key);
            } else if (!picked.current.delete(key)) picked.current.add(key);
            syncPicked();
            setSelectedNodeIds([active.data.id]);
          }}
          width={width ? `${width}px` : "100%"}
          height={height ? `${height}px` : "100%"}
          minH={height ? undefined : "100%"}
          mx="auto"
          overflow="auto"
          css={
            elementEdit
              ? {
                  "& [data-component-key]:hover, & [data-content-preview-element]":
                    { outline: `1px solid ${getChakraColorHex(themeColor)}` },
                }
              : undefined
          }
        >
          <EditableContent
            key={editing ? "editor" : "preview"}
            editOnMount={editing}
            onEditEnd={() => setEditingId(undefined)}
            nodeId={active.data.id}
            content={active.data.config.content}
            format={active.data.config.contentFormat as ContentFormat}
            autoHeight={active.data.config.contentFormat === "jsx"}
            color={colorText}
            previewControls={false}
          />
        </Box>
      </Box>
      {all && (
        <Box
          position="fixed"
          top={0}
          left="-10000px"
          w="100vw"
          pointerEvents="none"
          aria-hidden
        >
          {nodes.map((node) => (
            <Box
              key={node.data.id}
              ref={(element: HTMLElement | null) => {
                if (element) pages.current.set(node.data.id, element);
                else pages.current.delete(node.data.id);
              }}
              w={width ? `${width}px` : "100%"}
            >
              <EditableContent
                nodeId={node.data.id}
                content={node.data.config.content}
                format={node.data.config.contentFormat as ContentFormat}
                color={colorText}
                previewControls={false}
              />
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
