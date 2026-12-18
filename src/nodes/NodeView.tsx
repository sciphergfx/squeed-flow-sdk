import { Box, HStack, IconButton } from "@chakra-ui/react";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { PiMinusBold, PiPlusBold } from "react-icons/pi";
import { useFlowDiagramContext } from "../components/FlowDiagramContext";
import { FlowPort, type FlowPortProps } from "../components/FlowPort";
import { NodeFormPopover } from "../components/NodeFormPopover";
import TooltipIconButton from "../components/TooltipIconButton";
import { useNodeHasChildren } from "../hooks/useNodeHasChildren";
import { getChakraColorHex } from "../theme/colorUtils";
import { useCustomColors } from "../theme/useCustomColors";
import { EditableContent } from "./EditableContent";
import { NodeSubtitle } from "./NodeSubtitle";

interface NodeViewProps {
  data: any;
  isInverted?: boolean;
  isParent?: boolean;
  onOpenView?: () => void;
  editOnMount?: boolean;
  hoverLeaveDelay?: number;
  children: (args: NodeViewChildArgs) => React.ReactNode;
}

interface NodeViewChildArgs {
  id: string;
  data: any;
  isActive: boolean;
  isHovered: boolean;
  isLowZoom: boolean;
  isEditing: boolean;
  onSelect: (event: React.MouseEvent, viewToggle?: boolean) => void;
  onEditStart: () => void;
  onEditEnd: () => void;
}

const NodeView = ({
  data: nodeData,
  children,
  isInverted,
  isParent,
  onOpenView,
  editOnMount = false,
  hoverLeaveDelay = 0,
}: NodeViewProps) => {
  const {
    selectedNodeIds,
    setSelectedNodeIds,
    selectedEdgeId,
    setSelectedEdgeId,
    isMultiSelectMode,
    nodeGridOptions,
    isPerformanceMode,
    engineRef,
    callbacks,
    config,
    themeColor,
    direction,
    nodeViewModes,
  } = useFlowDiagramContext();
  const { background, border, colorText } = useCustomColors();
  const nodeRef = useRef<HTMLDivElement>(null);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    },
    [],
  );
  const [isHovered, setIsHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(
    editOnMount && !!config.editable && !config.readOnly,
  );
  const [formOpen, setFormOpen] = useState(false);

  const id = nodeData?.id;
  // The collapse pill anchors to whatever the node actually renders (an icon
  // square, an object table, a text block), not to the node wrapper box, so it
  // stays centred on the node across node types, sizes and zoom levels.
  const [pillBox, setPillBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
    boxW: number;
    boxH: number;
  }>();
  const pillParentRef = useRef<HTMLDivElement>(null);
  const pillKey = `${nodeData?.config?.collapsed}:${nodeViewModes[id]}:${direction}`;
  useLayoutEffect(() => {
    const box = pillParentRef.current ?? nodeRef.current;
    if (!box) return;
    if (nodeData?.config?.collapsed === undefined) return;
    if (nodeData?.config?.parentContainer) return;
    const measure = () => {
      const target =
        (box.querySelector("[data-flow-node-surface]") as HTMLElement | null) ??
        (box.lastElementChild as HTMLElement | null);
      if (!target) return;
      let x = 0;
      let y = 0;
      let element: HTMLElement | null = target;
      while (element && element !== box) {
        x += element.offsetLeft;
        y += element.offsetTop;
        element = element.offsetParent as HTMLElement | null;
      }
      const next = {
        x,
        y,
        w: target.offsetWidth,
        h: target.offsetHeight,
        boxW: box.offsetWidth,
        boxH: box.offsetHeight,
      };
      // Hover overlays resize the node; keep the last real geometry instead of
      // re-rendering on every pass (that reads as the pill flickering).
      setPillBox((current) =>
        current &&
        current.x === next.x &&
        current.y === next.y &&
        current.w === next.w &&
        current.h === next.h &&
        current.boxW === next.boxW &&
        current.boxH === next.boxH
          ? current
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [pillKey]);
  const hasChildren = useNodeHasChildren(id);
  const isActive = selectedNodeIds.includes(id);
  useEffect(() => {
    if (
      !isActive ||
      selectedNodeIds.length !== 1 ||
      config.readOnly ||
      isEditing ||
      formOpen
    )
      return;
    const enter = (event: KeyboardEvent) => {
      if (
        event.key !== "Enter" ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest(
          'button, input, textarea, select, a, [contenteditable], [role="textbox"], [role="dialog"], [role="menu"], [role="listbox"], [popover], [data-flow-content]',
        )
      )
        return;
      if (
        Array.from(
          document.querySelectorAll<HTMLElement>(
            'dialog[open], :popover-open, [role="dialog"], [role="menu"], [role="listbox"]',
          ),
        ).some(
          (element) =>
            element.getClientRects().length &&
            getComputedStyle(element).visibility !== "hidden",
        )
      )
        return;
      const toggle = Array.from(
        nodeRef.current?.querySelectorAll<HTMLButtonElement>(
          "[data-flow-content-toggle] button, button[data-flow-collapse-control]",
        ) ?? [],
      ).find(
        (button) =>
          button.closest("[data-node-id]")?.getAttribute("data-node-id") ===
            id &&
          !button.disabled &&
          button.getClientRects().length &&
          getComputedStyle(button).visibility !== "hidden",
      );
      const openDocument =
        !toggle &&
        nodeData?.type === "grid" &&
        nodeData.config?.documentId &&
        nodeRef.current?.getClientRects().length &&
        callbacks.onNodeHoverAction &&
        config.nodeOverlayActions?.find(
          (action) =>
            action.id === "open-document" &&
            (!action.nodeTypes || action.nodeTypes.includes(nodeData.type)),
        );
      if (!toggle && !openDocument) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) {
        if (toggle) toggle.click();
        else callbacks.onNodeHoverAction?.(openDocument.id, id, nodeData);
      }
    };
    window.addEventListener("keydown", enter, true);
    return () => window.removeEventListener("keydown", enter, true);
  }, [
    id,
    isActive,
    selectedNodeIds.length,
    config.readOnly,
    isEditing,
    formOpen,
    nodeData,
    callbacks.onNodeHoverAction,
    config.nodeOverlayActions,
  ]);
  const overlayActions = config.nodeOverlayActions?.filter(
    (action) =>
      (!action.nodeTypes || action.nodeTypes.includes(nodeData?.type)) &&
      !(action.id === "edit-element" && (nodeData?.config?.typeView === "media" || nodeData?.config?.media)),
  );
  const renderNodeOverlay = config.renderNodeOverlay;
  const HoverControls =
    nodeData?.type === "grid"
      ? config.customViews?.gridHoverControls
      : undefined;
  const overlayTop = nodeData?.type === "grid" ? "20px" : "-100px";
  const overlayOrigin = nodeData?.type === "grid" ? "top center" : undefined;
  const overlayTransform =
    nodeData?.type === "grid"
      ? "translateX(-50%) scale3d(1.8, 1.8, 1)"
      : "translateX(-50%) scale3d(3, 3, 1)";

  const isLowZoom = (() => {
    try {
      const zoom = engineRef.current?.zoom();
      return zoom !== undefined && zoom < 0.08;
    } catch {
      return false;
    }
  })();

  const handleClick = useCallback(
    (event: React.MouseEvent, viewToggle = false) => {
      if (isEditing || config.readOnly) return;
      if (nodeGridOptions?.fill && !event.shiftKey) return;
      if (
        event.detail === 2 &&
        !!nodeData?.config?.form &&
        !onOpenView &&
        !viewToggle &&
        !isMultiSelectMode &&
        !selectedEdgeId &&
        !event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        selectedNodeIds.length === 1 &&
        selectedNodeIds[0] === id
      ) {
        return;
      }
      const modifiers = {
        shiftKey: event.shiftKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        ...(viewToggle ? { viewToggle: true } : {}),
      };
      // one selection toolbar at a time
      if (selectedEdgeId) {
        setSelectedEdgeId(null);
        callbacks.onEdgeDeselect?.();
      }
      if (isMultiSelectMode || (event.shiftKey && nodeGridOptions?.fill)) {
        const isAlreadySelected = selectedNodeIds.includes(id);
        const newIds = isAlreadySelected
          ? selectedNodeIds.filter((nid) => nid !== id)
          : [...selectedNodeIds, id];
        setSelectedNodeIds(newIds);
        if (isAlreadySelected) {
          callbacks.onNodeDeselect?.();
        } else {
          callbacks.onNodeSelect?.(id, nodeData, modifiers);
        }
      } else {
        setSelectedNodeIds([id]);
        callbacks.onNodeSelect?.(id, nodeData, modifiers);
      }
    },
    [
      id,
      nodeData,
      selectedNodeIds,
      selectedEdgeId,
      isMultiSelectMode,
      nodeGridOptions,
      isEditing,
      onOpenView,
      setSelectedNodeIds,
      setSelectedEdgeId,
      callbacks,
      config,
    ],
  );

  const handleDoubleClick = useCallback(() => {
    if (isEditing || config.readOnly) return;
    callbacks.onNodeDoubleClick?.(id, nodeData);
  }, [id, nodeData, isEditing, callbacks, config]);

  const handleMouseEnter = useCallback(() => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => setIsHovered(true), 100);
  }, []);

  const handleMouseLeave = useCallback(
    (event: React.MouseEvent) => {
      if (
        event.relatedTarget instanceof Node &&
        nodeRef.current?.contains(event.relatedTarget)
      )
        return;
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      if (hoverLeaveDelay)
        hoverTimeoutRef.current = setTimeout(
          () => setIsHovered(false),
          hoverLeaveDelay,
        );
      else setIsHovered(false);
    },
    [hoverLeaveDelay],
  );

  const textForm =
    nodeData?.type === "text" &&
    !nodeData?.config?.parentContainer &&
    !nodeData?.config?.form;
  const formAvailable = textForm || nodeData?.config?.form !== null;
  const formHandlers = {
    tabIndex: formAvailable ? 0 : undefined,
    "aria-haspopup": formAvailable ? ("dialog" as const) : undefined,
    role: formAvailable ? ("group" as const) : undefined,
    "aria-label": formAvailable ? (nodeData?.label || nodeData?.headerTitle || id) : undefined,
    "aria-expanded": formAvailable ? formOpen : undefined,
    onDoubleClickCapture: (event: React.MouseEvent<HTMLDivElement>) => {
      if (
        (!formAvailable && !onOpenView) ||
        config.readOnly ||
        (textForm && !config.editable) ||
        isEditing ||
        !event.currentTarget.contains(event.target as Node) ||
        (event.target instanceof Element &&
          event.target.closest(
            "button, input, textarea, select, a, [contenteditable=true]",
          )) ||
        (event.target instanceof Element &&
          !nodeData?.config?.media &&
          nodeData?.config?.contentFormat !== "jsx" &&
          nodeData?.config?.contentFormat !== "html" &&
          !!event.target.closest("[data-flow-content]"))
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (selectedNodeIds.length !== 1 || selectedNodeIds[0] !== id) {
        setSelectedNodeIds([id]);
      }

      if (callbacks.onNodeDoubleClick?.(id, nodeData) === true) return;
      if (onOpenView) onOpenView();
      else setFormOpen(true);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (
        (!formAvailable && !onOpenView) ||
        config.readOnly ||
        (textForm && !config.editable) ||
        event.target !== event.currentTarget ||
        event.key !== "Enter"
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setSelectedNodeIds([id]);
      if (onOpenView) onOpenView();
      else setFormOpen(true);
    },
  };
  const formPopover = formAvailable && (
    <NodeFormPopover
      nodeAddress={id}
      active={isActive}
      label={nodeData.label || nodeData.headerTitle || "Node"}
      open={formOpen && (!textForm || (!!config.editable && !config.readOnly))}
      onClose={() => {
        setFormOpen(false);
        if (isActive) nodeRef.current?.focus({ preventScroll: true });
      }}
    >
      {textForm ? (
        <EditableContent
          nodeId={id}
          content={nodeData.label ?? nodeData.text ?? ""}
          color={getChakraColorHex(colorText)}
          editOnMount
          onChange={(text) => callbacks.onNodeLabelChange?.(id, String(text))}
          onEditEnd={() => setFormOpen(false)}
        />
      ) : undefined}
    </NodeFormPopover>
  );
  const shapePorts = Array.isArray(nodeData?.config?.ports)
    ? nodeData.config.ports.map((port: FlowPortProps) => (
        <FlowPort key={`${port.id}:${port.role}`} {...port} />
      ))
    : null;

  if (isParent) {
    return (
      <Box
        ref={nodeRef}
        {...formHandlers}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        cursor="pointer"
        position="relative"
      >
        {formPopover}
        {!isPerformanceMode &&
          (renderNodeOverlay ||
            (overlayActions && overlayActions.length > 0)) &&
          isHovered &&
          !isLowZoom && (
            <>
              <Box
                position="absolute"
                top={-150}
                left="0"
                right="0"
                height="150px"
                pointerEvents="auto"
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={handleMouseLeave}
              />
              {renderNodeOverlay ? (
                <Box
                  position="absolute"
                  zIndex={1000}
                  top={overlayTop}
                  transformOrigin={overlayOrigin}
                  left="50%"
                  pointerEvents="auto"
                  transform={overlayTransform}
                  onMouseEnter={() => setIsHovered(true)}
                  onMouseLeave={handleMouseLeave}
                  willChange="transform"
                >
                  {renderNodeOverlay({
                    nodeId: id,
                    nodeData,
                    isRoot: id === "root",
                    isParent: true,
                    isHovered,
                    setIsHovered,
                  })}
                </Box>
              ) : (
                <Box
                  position="absolute"
                  zIndex={1000}
                  top={overlayTop}
                  transformOrigin={overlayOrigin}
                  left="50%"
                  bg={background}
                  p={3}
                  borderColor={border}
                  borderWidth={1}
                  borderRadius="30px"
                  pointerEvents="auto"
                  transform={overlayTransform}
                  boxShadow="lg"
                  onMouseEnter={() => setIsHovered(true)}
                  onMouseLeave={handleMouseLeave}
                  willChange="transform"
                >
                  <HStack
                    px={2}
                    gap={2}
                    data-flow-grid-toolbar={
                      nodeData?.type === "grid" ? "" : undefined
                    }
                    css={
                      nodeData?.type === "grid"
                        ? {
                            "& button svg": {
                              width: "22px",
                              height: "22px",
                              minWidth: "22px",
                              minHeight: "22px",
                            },
                          }
                        : undefined
                    }
                  >
                    {overlayActions!.map((action, i) => (
                      <Box key={action.id} display="contents">
                        {i > 0 && (
                          <Box
                            borderColor={border}
                            height={5}
                            borderRightWidth={1}
                          />
                        )}
                        <TooltipIconButton
                          icon={action.icon}
                          label={action.label}
                          color={colorText}
                          bgColor={background}
                          borderColor={border}
                          textColor={colorText}
                          boxSize={5}
                          onClick={(e) => {
                            e.stopPropagation();
                            callbacks.onNodeHoverAction?.(
                              action.id,
                              id,
                              nodeData,
                            );
                          }}
                        />
                      </Box>
                    ))}
                    {HoverControls && <HoverControls data={nodeData} />}
                  </HStack>
                </Box>
              )}
            </>
          )}
        {children({
          id,
          data: nodeData,
          isActive,
          isHovered,
          isLowZoom,
          isEditing,
          onSelect: handleClick,
          onEditStart: () => setIsEditing(true),
          onEditEnd: () => setIsEditing(false),
        })}
        <NodeSubtitle data={nodeData} />
        {hasChildren &&
          !nodeData?.config?.parentContainer &&
          nodeData?.config?.collapsed !== undefined &&
          !(direction === "C" && id === "root") &&
          (() => {
            const pillVertical = direction === "TB" || direction === "BT";
            const pillOnLeft = isInverted || direction === "RL";
            const gutter = 16;
            const pillStyle = !pillBox
              ? { opacity: 0 }
              : pillVertical
                ? {
                    left: pillBox.x + pillBox.w / 2,
                    ...(direction === "BT"
                      ? { bottom: pillBox.boxH - pillBox.y + gutter }
                      : { top: pillBox.y + pillBox.h + gutter }),
                    transform: "translateX(-50%)",
                  }
                : pillOnLeft
                  ? {
                      right: pillBox.boxW - pillBox.x + gutter,
                      top: pillBox.y + pillBox.h / 2,
                      transform: "translateY(-50%)",
                    }
                  : {
                      left: pillBox.x + pillBox.w + gutter,
                      top: pillBox.y + pillBox.h / 2,
                      transform: "translateY(-50%)",
                    };
            return (
              <IconButton
                position="absolute"
                zIndex={2}
                {...pillStyle}
                data-flow-collapse-control=""
                onPointerDown={(e) => e.stopPropagation()}
                onPointerEnter={(e) => e.stopPropagation()}
                onPointerLeave={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onMouseEnter={(e) => e.stopPropagation()}
                onMouseLeave={(e) => e.stopPropagation()}
                aria-label={nodeData.config.collapsed ? "Expand" : "Collapse"}
                disabled={config.readOnly}
                onClick={(e) => {
                  e.stopPropagation();
                  callbacks.onNodeCollapse?.(id, !nodeData.config.collapsed);
                }}
                bgColor={getChakraColorHex(
                  nodeData?.viewProps?.bgColor || themeColor,
                )}
                size="md"
                color="gray.100"
                rounded="full"
                mr={2}
                px={2}
                py={4}
              >
                {nodeData.config.collapsed ? (
                  <PiPlusBold size={30} color={getChakraColorHex("gray.800")} />
                ) : (
                  <PiMinusBold
                    size={30}
                    color={getChakraColorHex("gray.800")}
                  />
                )}
              </IconButton>
            );
          })()}
      </Box>
    );
  }

  return (
    <Box
      ref={nodeRef}
      {...formHandlers}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      cursor="pointer"
      transition="transform 0.1s ease"
      position="relative"
    >
      {formPopover}
      {shapePorts}
      {!isPerformanceMode &&
        (renderNodeOverlay || (overlayActions && overlayActions.length > 0)) &&
        isHovered &&
        !isLowZoom && (
          <>
            <Box
              position="absolute"
              top={-150}
              left="0"
              right="0"
              height="150px"
              pointerEvents="auto"
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={handleMouseLeave}
            />
            {renderNodeOverlay ? (
              <Box
                position="absolute"
                zIndex={1000}
                top={overlayTop}
                transformOrigin={overlayOrigin}
                left="50%"
                pointerEvents="auto"
                transform={overlayTransform}
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={handleMouseLeave}
                willChange="transform"
              >
                {renderNodeOverlay({
                  nodeId: id,
                  nodeData,
                  isRoot: id === "root",
                  isParent: !!isParent,
                  isHovered,
                  setIsHovered,
                })}
              </Box>
            ) : (
              <Box
                position="absolute"
                zIndex={1000}
                top={overlayTop}
                transformOrigin={overlayOrigin}
                left="50%"
                bg={background}
                p={3}
                borderColor={border}
                borderWidth={1}
                borderRadius="30px"
                pointerEvents="auto"
                transform={overlayTransform}
                boxShadow="lg"
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={handleMouseLeave}
                willChange="transform"
              >
                <HStack
                  px={2}
                  gap={2}
                  data-flow-grid-toolbar={
                    nodeData?.type === "grid" ? "" : undefined
                  }
                  css={
                    nodeData?.type === "grid"
                      ? {
                          "& button svg": {
                            width: "22px",
                            height: "22px",
                            minWidth: "22px",
                            minHeight: "22px",
                          },
                        }
                      : undefined
                  }
                >
                  {overlayActions!.map((action, i) => (
                    <Box key={action.id} display="contents">
                      {i > 0 && (
                        <Box
                          borderColor={border}
                          height={5}
                          borderRightWidth={1}
                        />
                      )}
                      <TooltipIconButton
                        icon={action.icon}
                        label={action.label}
                        color={colorText}
                        bgColor={background}
                        borderColor={border}
                        textColor={colorText}
                        boxSize={5}
                        onClick={(e) => {
                          e.stopPropagation();
                          callbacks.onNodeHoverAction?.(
                            action.id,
                            id,
                            nodeData,
                          );
                        }}
                      />
                    </Box>
                  ))}
                  {HoverControls && <HoverControls data={nodeData} />}
                </HStack>
              </Box>
            )}
          </>
        )}
      <Box
        ref={pillParentRef}
        position="relative"
        display="flex"
        h="100%"
        w="100%"
      >
        {hasChildren &&
          !nodeData?.config?.parentContainer &&
          nodeData?.config?.collapsed !== undefined &&
          !(direction === "C" && id === "root") &&
          !isParent &&
          (() => {
            const pillVertical = direction === "TB" || direction === "BT";
            const pillOnLeft = isInverted || direction === "RL";
            const gutter = 16;
            const pillStyle = !pillBox
              ? { opacity: 0 }
              : pillVertical
                ? {
                    left: pillBox.x + pillBox.w / 2,
                    ...(direction === "BT"
                      ? { bottom: pillBox.boxH - pillBox.y + gutter }
                      : { top: pillBox.y + pillBox.h + gutter }),
                    transform: "translateX(-50%)",
                  }
                : pillOnLeft
                  ? {
                      right: pillBox.boxW - pillBox.x + gutter,
                      top: pillBox.y + pillBox.h / 2,
                      transform: "translateY(-50%)",
                    }
                  : {
                      left: pillBox.x + pillBox.w + gutter,
                      top: pillBox.y + pillBox.h / 2,
                      transform: "translateY(-50%)",
                    };
            return (
              <IconButton
                position="absolute"
                zIndex={2}
                {...pillStyle}
                data-flow-collapse-control=""
                onPointerDown={(e) => e.stopPropagation()}
                onPointerEnter={(e) => e.stopPropagation()}
                onPointerLeave={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onMouseEnter={(e) => e.stopPropagation()}
                onMouseLeave={(e) => e.stopPropagation()}
                aria-label={nodeData.config.collapsed ? "Expand" : "Collapse"}
                disabled={config.readOnly}
                onClick={(e) => {
                  e.stopPropagation();
                  callbacks.onNodeCollapse?.(id, !nodeData.config.collapsed);
                }}
                bgColor={getChakraColorHex(
                  nodeData?.viewProps?.bgColor || themeColor,
                )}
                size="md"
                color="gray.100"
                rounded="full"
                mr={2}
                px={2}
                py={4}
              >
                {nodeData.config.collapsed ? (
                  <PiPlusBold size={30} color={getChakraColorHex("gray.800")} />
                ) : (
                  <PiMinusBold
                    size={30}
                    color={getChakraColorHex("gray.800")}
                  />
                )}
              </IconButton>
            );
          })()}
        {children({
          id,
          data: nodeData,
          isActive,
          isHovered,
          isLowZoom,
          isEditing,
          onSelect: handleClick,
          onEditStart: () => setIsEditing(true),
          onEditEnd: () => setIsEditing(false),
        })}
      </Box>
      <NodeSubtitle
        data={nodeData}
        caption={
          !!nodeData.config?.labelBelow && nodeViewModes[id] !== "properties"
        }
      />
    </Box>
  );
};

export default memo(NodeView);
