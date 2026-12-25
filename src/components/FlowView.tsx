import { Box } from "@chakra-ui/react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { calculateOptimalSpacing } from "../core/layoutCalculations";
import { connectionIssue } from "../core/workflowContract";
import {
  Canvas,
  type CanvasEdge,
  type CanvasNode,
  type ContainerStyle,
  type FlowEngine,
} from "../engine";
import { getNodeBorderWidth } from "../nodes/nodeBorder";
import DefaultViews from "../nodes/nodeViews";
import {
  blendHexColors,
  getChakraColorHex,
  LIGHT_BLACK,
} from "../theme/colorUtils";
import {
  useCustomColors,
  useThemeContentColors,
} from "../theme/useCustomColors";
import type {
  FlowDiagramEdge,
  FlowDiagramNode,
  FlowEdgeProperties,
  ParentNodeStyle,
} from "../types";
import DotPatternBackground from "./DotPattern";
import { useFlowDiagramContext } from "./FlowDiagramContext";

/** cytoscape `:parent` stylesheet defaults */
export const PARENT_BG_OPACITY = 0.4;
const PARENT_DEFAULTS = {
  borderWidth: 6,
  borderStyle: "solid" as const,
  borderRadius: 50,
  fontSize: 70,
  padding: 120,
  labelPosition: "top" as const,
  labelMargin: 90,
};

interface FlowViewProps {
  nodes: FlowDiagramNode[];
  edges: FlowDiagramEdge[];
}

const FlowView = ({ nodes, edges }: FlowViewProps) => {
  const {
    themeColor,
    spacing,
    edgeRadius,
    backgroundVariant,
    backgroundSelected,
    setBackgroundSelected,
    edgeColor,
    direction,
    nodeAlignment,
    edgeMode,
    compactPropertyLayout,
    workflowContract,
    parentNodeStyle: parentDefaults,
    engineRef,
    callbacks,
    config,
    selectedNodeIds,
    setSelectedNodeIds,
    selectedEdgeId,
    setSelectedEdgeId,
    setIsPerformanceMode,
    setNodeGridOptions,
    fillRadiusEditedIds,
    isZoomMode,
    setIsZoomMode,
    isMultiSelectMode,
    setIsMultiSelectMode,
    isDragMode,
    setIsDragMode,
    isEdgeHandlesEnabled,
    setIsEdgeHandlesEnabled,
    isArrayNodeMode,
  } = useFlowDiagramContext();
  const containerRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<FlowEngine | null>(null);
  const pendingDrawFocus = useRef<{
    sourceId: string;
    nodeIds: Set<string>;
    reverse: boolean;
  } | null>(null);

  const isPerformanceMode = nodes.length > 200;
  useEffect(() => {
    setIsPerformanceMode(isPerformanceMode);
  }, [isPerformanceMode, setIsPerformanceMode]);

  const { edgeSep, rankSep, spacingFactor } = useMemo(() => {
    const base = calculateOptimalSpacing(nodes.length);
    const scale =
      config.nodeGridSpacing === "layout" && spacing < 0.5
        ? spacing * 1.3
        : spacing < 1
          ? 0.3 + 0.7 * spacing
          : 0.5 + 0.5 * spacing;
    return {
      edgeSep: base.edgeSep * scale,
      rankSep: base.rankSep * scale,
      spacingFactor: 1.3 + (spacing - 1) * (spacing < 1 ? 0.4 : 0.3),
    };
  }, [nodes.length, spacing, config.nodeGridSpacing]);

  const { bgColor: highlightColor } = useThemeContentColors(themeColor);
  const {
    canvas: bgColor,
    borderSecondary: borderColor,
    colorText,
  } = useCustomColors();

  const effectiveBgColor =
    backgroundVariant === "transparent"
      ? "transparent"
      : config.backgroundColor || bgColor;

  const getColorHex = useCallback(
    (color) => {
      if (!color) return getChakraColorHex(themeColor);
      switch (color) {
        case "dark":
          return getChakraColorHex(effectiveBgColor);
        case "light":
          return getChakraColorHex(borderColor);
        default:
          return getChakraColorHex(color);
      }
    },
    [themeColor, effectiveBgColor, borderColor],
  );

  const isDark = config.colorMode === "dark";
  const autoLineColor = isDark ? getChakraColorHex("gray.500") : LIGHT_BLACK;
  const connectorColor = !isDark
    ? autoLineColor
    : highlightColor?.includes("gray")
      ? "whitesmoke"
      : getColorHex(highlightColor);
  const lineColor = edgeColor ? getColorHex(edgeColor) : autoLineColor;

  const initialViewport = useMemo(
    () =>
      config.initialViewport || {
        pan: { x: 0, y: 0 },
        zoom:
          config.nodeGrid?.enabled && config.nodeGrid.options.fill ? 1 : 0.01,
      },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const layoutDirection = (direction === "C" ? "LR" : direction) as
    | "LR"
    | "RL"
    | "TB"
    | "BT";

  // Resolve container style: per-node viewProps > config.parentNodeStyle > theme defaults
  const resolveParentStyle = useCallback(
    (
      viewProps?: ParentNodeStyle,
    ): Required<Pick<ParentNodeStyle, "bgColor" | "bgOpacity">> &
      ParentNodeStyle => {
      const s = { ...parentDefaults, ...viewProps };
      return {
        ...s,
        bgColor: s.bgColor || themeColor,
        bgOpacity: s.outline ? 0 : (s.bgOpacity ?? PARENT_BG_OPACITY),
      };
    },
    [parentDefaults, themeColor],
  );

  const nodeById = useMemo(() => {
    const m = new Map<string, FlowDiagramNode>();
    for (const n of nodes) if (n.data?.id) m.set(n.data.id, n);
    return m;
  }, [nodes]);

  const edgeById = useMemo(() => {
    const m = new Map<string, FlowDiagramEdge>();
    for (const e of edges) if (e.data?.id) m.set(e.data.id, e);
    return m;
  }, [edges]);

  const containerStyle = useCallback(
    (id: string): ContainerStyle & { padding: number } => {
      const data = nodeById.get(id)?.data;
      const s = resolveParentStyle(data?.viewProps);
      const fill = getChakraColorHex(s.bgColor);
      const subtitleLines =
        (data?.config?.edited ? 1 : 0) + (typeof data?.config?.subtitle === "string" && data.config.subtitle ? 1 : 0);
      return {
        animated: !!data?.isNodeAnimated && !isPerformanceMode,
        animationVariant: data?.nodeAnimationVariant,
        animationColor: getChakraColorHex(s.borderColor || themeColor),
        bgColor: s.outline ? "transparent" : fill,
        bgOpacity: s.bgOpacity,
        borderColor: s.borderColor
          ? getChakraColorHex(s.borderColor)
          : s.outline && s.bgColor === "transparent"
            ? getChakraColorHex(themeColor)
            : fill,
        borderWidth: getNodeBorderWidth(
          s.borderWidth,
          PARENT_DEFAULTS.borderWidth,
        ),
        borderStyle: s.borderStyle ?? PARENT_DEFAULTS.borderStyle,
        borderRadius: s.borderRadius ?? PARENT_DEFAULTS.borderRadius,
        textColor: s.textColor
          ? getChakraColorHex(s.textColor)
          : s.outline || s.bgColor === "transparent"
            ? getChakraColorHex(colorText)
            : fill,
        fontSize: s.fontSize ?? PARENT_DEFAULTS.fontSize,
        labelPosition: s.labelPosition ?? PARENT_DEFAULTS.labelPosition,
        labelMargin: PARENT_DEFAULTS.labelMargin,
        labelBg:
          blendHexColors(getColorHex("dark"), fill, s.bgOpacity) ??
          getColorHex("dark"),
        padding: (s.padding ?? PARENT_DEFAULTS.padding) + subtitleLines * 150,
      };
    },
    [
      resolveParentStyle,
      nodeById,
      colorText,
      themeColor,
      isPerformanceMode,
      getColorHex,
    ],
  );

  // Spread parallel/opposite edges so taxi segments and labels don't stack
  const parallelTurns = useMemo(() => {
    const groups = new Map<string, { id: string; source: string }[]>();
    for (const e of edges) {
      const s = e.data?.source;
      const t = e.data?.target;
      if (!s || !t || s === t) continue;
      const key = s < t ? `${s}|${t}` : `${t}|${s}`;
      const g = groups.get(key);
      if (g) g.push({ id: e.data.id, source: s });
      else groups.set(key, [{ id: e.data.id, source: s }]);
    }
    const turns = new Map<string, number>();
    for (const [key, group] of groups) {
      if (group.length < 2) continue;
      const first = key.split("|")[0];
      const step = Math.min(20, 70 / group.length);
      group.forEach(({ id, source }, i) => {
        const t = 50 + (i - (group.length - 1) / 2) * step;
        turns.set(id, (source === first ? t : 100 - t) / 100);
      });
    }
    return turns;
  }, [edges]);

  const canvasEdges = useMemo<CanvasEdge[]>(() => {
    const canvasHex = getColorHex("dark");
    return edges
      .filter((e) => e.data?.id && e.data.source && e.data.target)
      .map(({ data }) => {
        let labelBg = canvasHex;
        // Inside a compound node the label bg should match the container, not the canvas
        const sp = nodeById.get(data.source)?.data?.parent;
        const tp = nodeById.get(data.target)?.data?.parent;
        if (sp && sp === tp) {
          const ps = resolveParentStyle(nodeById.get(sp)?.data?.viewProps);
          const blended = blendHexColors(
            canvasHex,
            getChakraColorHex(ps.bgColor),
            ps.bgOpacity,
          );
          if (blended) labelBg = blended;
        }
        return {
          id: data.id,
          data,
          type: data.type ?? config.edgeType ?? "rounded-orthogonal",
          source: data.source,
          target: data.target,
          sourceProperty: data.sourceProperty,
          targetProperty: data.targetProperty,
          label: data.label,
          validationIssue:
            (edgeMode === "auto" || edgeMode === "properties") &&
            (data.sourceProperty !== undefined ||
              data.targetProperty !== undefined) &&
            workflowContract
              ? connectionIssue(workflowContract, data)
              : undefined,
          color: edgeColor
            ? lineColor
            : data.color
              ? getChakraColorHex(data.color)
              : lineColor,
          connectorColor: edgeColor
            ? lineColor
            : data.color
              ? getChakraColorHex(data.color)
              : connectorColor,
          labelBg,
          dashed: !!data.isEdgeDashed,
          animated: !!data.isEdgeAnimated,
          inverted: !!data.isInverted,
          turn: parallelTurns.get(data.id) ?? 0.5,
        };
      });
  }, [
    edges,
    lineColor,
    connectorColor,
    edgeColor,
    parallelTurns,
    config.edgeType,
    edgeMode,
    workflowContract,
    nodeById,
    resolveParentStyle,
    getColorHex,
  ]);

  const parentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const n of nodes) {
      if (n.data?.parent) ids.add(n.data.parent);
    }
    return ids;
  }, [nodes]);

  const edgeBySource = useMemo(() => {
    const map = new Map<string, any>();
    for (const edge of edges) {
      const owner = edge.data.isInverted ? edge.data.target : edge.data.source;
      if (owner && !map.has(owner)) map.set(owner, edge.data);
    }
    for (const edge of edges) {
      if (edge.data.connection) continue;
      const owner = edge.data.isInverted ? edge.data.target : edge.data.source;
      const child = edge.data.isInverted ? edge.data.source : edge.data.target;
      if (child.startsWith(`${owner}.`)) {
        map.set(owner, edge.data);
        map.set(child, edge.data);
      }
    }
    return map;
  }, [edges]);

  const canvasNodes = useMemo<CanvasNode[]>(() => {
    const Views = { ...DefaultViews, ...config.customViews };
    return nodes
      .filter((n) => n.data?.id)
      .map((node) => {
        const isParentContainer = parentIds.has(node.data.id);
        const nodeLabel = isParentContainer
          && node.data.type !== "prompt" ? (node.data.label ?? node.data.headerTitle ?? "Container")
          : undefined;
        const resolveView = (views: typeof DefaultViews) =>
          node.data.type === "prompt"
            ? views.prompt
            : isParentContainer
              ? views.parentContainer
              : views[node.data.type] || views.text;
        const DefaultView = resolveView(DefaultViews);
        const ViewComponent = resolveView(Views);
        // Custom views may wrap the default rendering instead of replacing it.
        const isCustomView = ViewComponent !== DefaultView;
        const FillComponent = config.customViews?.fillNode ?? ViewComponent;
        const edgeData = edgeBySource.get(node.data.id);
        const viewProps = {
          ...node,
          isInverted: node.data.config?.isInverted ?? edgeData?.isInverted,
          isParent: isParentContainer,
          containerStyle: isParentContainer
            ? containerStyle(node.data.id)
            : undefined,
        };
        return {
          id: node.data.id,
          collapsed: node.data.config?.collapsed,
          parent: node.data.parent,
          acceptsChildren:
            !!node.data.config?.parentContainer || parentIds.has(node.data.id),
          label: nodeLabel,
          animated: !!node.data.isNodeAnimated,
          animationVariant: node.data.nodeAnimationVariant,
          hasCollapseControl: node.data.config?.collapsed !== undefined,
          animationColor: getChakraColorHex(
            node.data.viewProps?.borderColor || themeColor,
          ),
          animationWidth: getNodeBorderWidth(
            node.data.viewProps?.borderWidth,
            8,
          ),
          element: (
            <ViewComponent
              {...viewProps}
              {...(isCustomView ? { renderNode: DefaultView } : {})}
              key={`${node.data.id}-${themeColor}`}
            />
          ),
          fillElement:
            fillRadiusEditedIds.has(node.data.id) &&
            !config.customViews?.fillNode ? undefined : (
              <FillComponent
                {...viewProps}
                {...(config.customViews?.fillNode || isCustomView
                  ? { renderNode: DefaultView }
                  : {})}
                data={{
                  ...node.data,
                  viewProps: fillRadiusEditedIds.has(node.data.id)
                    ? node.data.viewProps
                    : { ...node.data.viewProps, borderRadius: 0 },
                }}
                containerStyle={
                  viewProps.containerStyle &&
                  !fillRadiusEditedIds.has(node.data.id)
                    ? { ...viewProps.containerStyle, borderRadius: 0 }
                    : viewProps.containerStyle
                }
                key={`${node.data.id}-${themeColor}`}
              />
            ),
        };
      });
  }, [
    nodes,
    parentIds,
    edgeBySource,
    themeColor,
    config.customViews,
    containerStyle,
    fillRadiusEditedIds,
  ]);

  const layoutDebounce = useMemo(() => {
    if (isPerformanceMode) return 300;
    if (nodes.length > 50) return 150;
    if (nodes.length > 20) return 100;
    return 50;
  }, [nodes.length, isPerformanceMode]);

  // ── refs for handlers ──
  const configRef = useRef(config);
  configRef.current = config;
  const isZoomModeRef = useRef(isZoomMode);
  isZoomModeRef.current = isZoomMode;
  const isArrayNodeModeRef = useRef(isArrayNodeMode);
  isArrayNodeModeRef.current = isArrayNodeMode;
  const selectedNodeIdsRef = useRef(selectedNodeIds);
  selectedNodeIdsRef.current = selectedNodeIds;
  const selectedEdgeIdRef = useRef(selectedEdgeId);
  selectedEdgeIdRef.current = selectedEdgeId;
  const isMultiSelectModeRef = useRef(isMultiSelectMode);
  isMultiSelectModeRef.current = isMultiSelectMode;
  const nodeByIdRef = useRef(nodeById);
  nodeByIdRef.current = nodeById;
  const edgeByIdRef = useRef(edgeById);
  edgeByIdRef.current = edgeById;
  const previousEdgesRef = useRef(new Map<string, FlowDiagramEdge>());
  useEffect(() => {
    const current = new Map(
      [...edgeById].filter(
        ([, edge]) =>
          nodeById.has(edge.data.source) && nodeById.has(edge.data.target),
      ),
    );
    const previous = previousEdgesRef.current;
    previousEdgesRef.current = current;
    for (const [id, edge] of previous) {
      if (current.has(id)) continue;
      if (selectedEdgeIdRef.current === id) {
        setSelectedEdgeId(null);
        callbacks.onEdgeDeselect?.();
      }
      callbacks.onEdgeRemove?.(id, edge.data);
    }
  }, [edgeById, nodeById, callbacks, setSelectedEdgeId]);

  // Wheel: pan by default, zoom in zoom mode or with ⌘/Ctrl
  useEffect(() => {
    const el = containerRef.current;
    if (!engine || !el) return;
    let panRafId: number | null = null;
    let zoomRafId: number | null = null;
    let accPanDX = 0;
    let accPanDY = 0;
    let accZoomDY = 0;
    let lastZoomClientX = 0;
    let lastZoomClientY = 0;

    const wheelHandler = (e: WheelEvent) => {
      if (configRef.current.readOnly) return;
      if (
        configRef.current.minZoom === configRef.current.maxZoom &&
        configRef.current.minZoom !== undefined &&
        el.parentElement?.closest(".flow-sdk-canvas")
      )
        return;
      const fullscreenElement = el.ownerDocument.fullscreenElement;
      if (
        fullscreenElement &&
        fullscreenElement !== el &&
        el.contains(fullscreenElement) &&
        e.target instanceof Node &&
        fullscreenElement.contains(e.target)
      )
        return;
      e.preventDefault();
      e.stopPropagation();

      const isZoom = isZoomModeRef.current || e.metaKey || e.ctrlKey;

      if (isZoom) {
        accZoomDY += e.deltaY;
        lastZoomClientX = e.clientX;
        lastZoomClientY = e.clientY;

        if (zoomRafId === null) {
          zoomRafId = requestAnimationFrame(() => {
            zoomRafId = null;
            const cfg = configRef.current;
            const zoom = engine.zoom();
            const dy = accZoomDY;
            accZoomDY = 0;

            // Equal wheel distances produce equal zoom ratios, even at fit scale.
            let newZoom = zoom * Math.exp(-dy / 1000);
            newZoom = Math.max(
              cfg.minZoom ?? 0.01,
              Math.min(cfg.maxZoom ?? 1.5, newZoom),
            );
            const rect = el.getBoundingClientRect();
            engine.zoomAt(newZoom, {
              x: lastZoomClientX - rect.left,
              y: lastZoomClientY - rect.top,
            });
          });
        }
      } else {
        accPanDX += e.deltaX;
        accPanDY += e.deltaY;

        if (panRafId === null) {
          panRafId = requestAnimationFrame(() => {
            panRafId = null;
            const pan = engine.pan();
            // Pan is already in screen pixels, including at low zoom.
            const dx = accPanDX;
            const dy = accPanDY;
            accPanDX = 0;
            accPanDY = 0;

            engine.pan({
              x: pan.x - dx,
              y: pan.y - dy,
            });
          });
        }
      }
    };
    el.addEventListener("wheel", wheelHandler, { passive: false });

    return () => {
      el.removeEventListener("wheel", wheelHandler);
      if (panRafId !== null) cancelAnimationFrame(panRafId);
      if (zoomRafId !== null) cancelAnimationFrame(zoomRafId);
    };
  }, [engine]);

  useEffect(() => {
    if (config.disableKeyboardShortcuts) return;
    const handler = (e: KeyboardEvent) => {
      if (configRef.current.readOnly) return;
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable ||
        // Forms and panels own their keys: Backspace/Delete must edit text,
        // never delete the selected node behind them.
        !!target.closest?.(
          "select, dialog, [role='dialog'], [data-form-field], [data-form-select], [data-runtime-binding]",
        )
      )
        return;

      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        const container = containerRef.current;
        const activeEngine = engineRef.current;
        const canvas =
          container?.querySelector<HTMLElement>(".flow-sdk-canvas");
        if (
          !container ||
          !canvas ||
          !activeEngine ||
          (target !== container &&
            (target.closest(".flow-sdk-canvas") !== canvas ||
              !target.closest(".flow-sdk-node") ||
              target.querySelector(":scope > .flow-sdk-canvas") ||
              target.closest(
                'button, input, textarea, select, a, [contenteditable], [role="button"], [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [data-flow-content]',
              ))) ||
          e.defaultPrevented ||
          e.isComposing ||
          e.shiftKey ||
          e.ctrlKey ||
          e.metaKey ||
          e.altKey ||
          isMultiSelectModeRef.current ||
          selectedNodeIdsRef.current.length > 1 ||
          canvas.querySelector(
            "[data-grid-dragging], .flow-sdk-ghost, .flow-sdk-box",
          ) ||
          Array.from(
            document.querySelectorAll<HTMLElement>(
              'dialog[open], :popover-open, [role="dialog"], [role="menu"], [role="listbox"]',
            ),
          ).some(
            (element) =>
              element.getClientRects().length > 0 &&
              getComputedStyle(element).visibility !== "hidden",
          )
        )
          return;
        const bounds = canvas.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        const center = activeEngine.clientToModel(
          bounds.left + bounds.width / 2,
          bounds.top + bounds.height / 2,
        );
        const selectedId = selectedNodeIdsRef.current[0];
        const origin =
          (selectedId && activeEngine.getNodeBox(selectedId)) || center;
        const horizontal = e.key === "ArrowLeft" || e.key === "ArrowRight";
        const sign = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
        let nearest:
          | {
              id: string;
              box: NonNullable<ReturnType<FlowEngine["getNodeBox"]>>;
              distance: number;
            }
          | undefined;
        for (const element of canvas.querySelectorAll<HTMLElement>(
          ".flow-sdk-node",
        )) {
          if (element.closest(".flow-sdk-canvas") !== canvas) continue;
          const id = element.getAttribute("data-node-id");
          if (!id || id === selectedId || !nodeByIdRef.current.has(id))
            continue;
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          if (
            !rect.width ||
            !rect.height ||
            style.visibility === "hidden" ||
            style.opacity === "0"
          )
            continue;
          const box = activeEngine.getNodeBox(id);
          if (!box) continue;
          const deltaX = box.x - origin.x;
          const deltaY = box.y - origin.y;
          if ((horizontal ? deltaX : deltaY) * sign <= 0.01) continue;
          const distance = Math.hypot(deltaX, deltaY);
          if (!nearest || distance < nearest.distance)
            nearest = { id, box, distance };
        }
        e.preventDefault();
        e.stopPropagation();
        if (!nearest) return;
        if (selectedEdgeIdRef.current) {
          setSelectedEdgeId(null);
          callbacks.onEdgeDeselect?.();
        }
        setSelectedNodeIds([nearest.id]);
        callbacks.onNodeSelect?.(
          nearest.id,
          nodeByIdRef.current.get(nearest.id)!.data,
          {
            shiftKey: false,
            ctrlKey: false,
            metaKey: false,
            altKey: false,
            keyboardNavigation: true,
          },
        );
        const pan = activeEngine.pan();
        const zoom = activeEngine.zoom();
        activeEngine.pan(
          {
            x: pan.x + (center.x - nearest.box.x) * zoom,
            y: pan.y + (center.y - nearest.box.y) * zoom,
          },
          true,
        );
        return;
      }

      if (e.key === "z" || e.key === "Z") setIsZoomMode(!isZoomModeRef.current);
      if (e.key === "m" || e.key === "M")
        setIsMultiSelectMode(!isMultiSelectMode);
      if (e.key === "d" || e.key === "D") setIsDragMode(!isDragMode);
      if (
        (e.key === "v" || e.key === "V") &&
        !e.repeat &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        target.tagName !== "SELECT"
      )
        setIsEdgeHandlesEnabled(!isEdgeHandlesEnabled);

      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedEdgeIdRef.current
      ) {
        e.preventDefault();
        const edgeId = selectedEdgeIdRef.current;
        callbacks.onEdgeDelete?.(
          edgeId,
          edgeByIdRef.current.get(edgeId)?.data ?? { id: edgeId },
        );
        setSelectedEdgeId(null);
        return;
      }

      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedNodeIdsRef.current.length > 0
      ) {
        e.preventDefault();
        const ids = selectedNodeIdsRef.current.filter((id) => id !== "root");
        if (ids.length === 0) return;
        for (const nodeId of ids) {
          const nodeData = nodeByIdRef.current.get(nodeId)?.data;
          callbacks.onNodeDelete?.(nodeId, nodeData || {});
        }
        setSelectedNodeIds([]);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [
    isMultiSelectMode,
    isDragMode,
    isEdgeHandlesEnabled,
    setIsEdgeHandlesEnabled,
    setIsZoomMode,
    setIsMultiSelectMode,
    setIsDragMode,
    config.disableKeyboardShortcuts,
    callbacks,
    setSelectedNodeIds,
    setSelectedEdgeId,
  ]);

  // ── canvas callbacks ──
  const handleInit = useCallback(
    (eng: FlowEngine) => {
      engineRef.current = eng;
      setEngine(eng);
      callbacks.onInit?.(eng);
    },
    [engineRef, callbacks],
  );

  const handleViewportChange = useCallback(
    (vp) => callbacks.onViewportChange?.(vp),
    [callbacks],
  );

  const handleEdgeSelect = useCallback(
    (id: string) => {
      const data = edgeByIdRef.current.get(id)?.data ?? { id };
      if (selectedEdgeIdRef.current === id && isMultiSelectModeRef.current) {
        setSelectedEdgeId(null);
        callbacks.onEdgeDeselect?.();
        return;
      }
      // one selection toolbar at a time
      if (selectedNodeIdsRef.current.length) setSelectedNodeIds([]);
      setSelectedEdgeId(id);
      callbacks.onEdgeSelect?.(id, data);
    },
    [callbacks, setSelectedEdgeId, setSelectedNodeIds],
  );

  // Tap on empty canvas clears node and edge selection
  const handleBackgroundTap = useCallback(() => {
    containerRef.current?.focus({ preventScroll: true });
    setBackgroundSelected(
      config.bottomBarCollapsed ??
        (selectedNodeIdsRef.current.length > 0 ||
          !!selectedEdgeIdRef.current ||
          !backgroundSelected),
    );
    callbacks.onBackgroundClick?.();
    if (!configRef.current.readOnly) {
      const visited = new Set<string>();
      for (const selectedId of selectedNodeIdsRef.current) {
        let node = nodeByIdRef.current.get(selectedId);
        while (node && !visited.has(node.data.id)) {
          visited.add(node.data.id);
          if (
            parentIds.has(node.data.id) &&
            node.data.config?.collapsed !== true
          )
            callbacks.onNodeCollapse?.(node.data.id, true);
          node = node.data.parent
            ? nodeByIdRef.current.get(node.data.parent)
            : undefined;
        }
      }
    }
    if (selectedNodeIdsRef.current.length) {
      setSelectedNodeIds([]);
      callbacks.onNodeDeselect?.();
    }
    if (selectedEdgeIdRef.current) {
      setSelectedEdgeId(null);
      callbacks.onEdgeDeselect?.();
    }
  }, [
    callbacks,
    setSelectedNodeIds,
    setSelectedEdgeId,
    setBackgroundSelected,
    backgroundSelected,
    config.bottomBarCollapsed,
    parentIds,
  ]);

  useEffect(() => {
    if (config.disableKeyboardShortcuts) return;
    const escape = (event: KeyboardEvent) => {
      const container = containerRef.current;
      const canvas = container?.querySelector(".flow-sdk-canvas");
      const target = event.target;
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        configRef.current.readOnly ||
        !selectedNodeIdsRef.current.length ||
        !container ||
        !canvas ||
        !container.getClientRects().length ||
        document.fullscreenElement ||
        canvas.querySelector(
          "[data-grid-dragging], .flow-sdk-ghost, .flow-sdk-box",
        )
      )
        return;
      if (
        target instanceof Element &&
        (target.closest(
          'input, textarea, select, [contenteditable], [role="textbox"], [role="combobox"], dialog, [role="dialog"], [role="menu"], [role="listbox"], [popover]',
        ) ||
          (target !== document.body && !container.contains(target)) ||
          (target.closest(".flow-sdk-canvas") &&
            target.closest(".flow-sdk-canvas") !== canvas))
      )
        return;
      if (
        Array.from(
          document.querySelectorAll<HTMLElement>(
            'dialog[open], :popover-open, [role="dialog"], [role="menu"], [role="listbox"]',
          ),
        ).some(
          (element) =>
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility !== "hidden",
        )
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      handleBackgroundTap();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [config.disableKeyboardShortcuts, handleBackgroundTap]);

  const handleBoxSelect = useCallback(
    (ids: string[]) => {
      const cur = selectedNodeIdsRef.current;
      const added = ids.filter((id) => !cur.includes(id));
      if (!added.length) return;
      setSelectedNodeIds([...cur, ...added]);
      for (const id of added)
        callbacks.onNodeSelect?.(
          id,
          nodeByIdRef.current.get(id)?.data ?? { id },
        );
    },
    [callbacks, setSelectedNodeIds],
  );

  const handleContainerSelect = useCallback(
    (id: string, modifiers?: import("../types").NodeSelectionModifiers) => {
      if (selectedEdgeIdRef.current) {
        setSelectedEdgeId(null);
        callbacks.onEdgeDeselect?.();
      }
      if (isMultiSelectModeRef.current) {
        const current = selectedNodeIdsRef.current;
        const isAlreadySelected = current.includes(id);
        setSelectedNodeIds(
          isAlreadySelected
            ? current.filter((selectedId) => selectedId !== id)
            : [...current, id],
        );
        if (isAlreadySelected) callbacks.onNodeDeselect?.();
        else
          callbacks.onNodeSelect?.(
            id,
            nodeByIdRef.current.get(id)?.data ?? { id },
            modifiers,
          );
        return;
      }
      setSelectedNodeIds([id]);
      callbacks.onNodeSelect?.(
        id,
        nodeByIdRef.current.get(id)?.data ?? { id },
        modifiers,
      );
    },
    [callbacks, setSelectedNodeIds],
  );

  const pendingEdgeFocus = useRef<{
    source: string;
    target: string;
    edgeIds: Set<string>;
  } | null>(null);
  const handleEdgeDraw = useCallback(
    (source: string, target: string, properties?: FlowEdgeProperties) => {
      pendingEdgeFocus.current = {
        source,
        target,
        edgeIds: new Set(edgeByIdRef.current.keys()),
      };
      try {
        callbacks.onEdgeCreate?.(source, target, properties);
      } catch (error) {
        pendingEdgeFocus.current = null;
        throw error;
      }
    },
    [callbacks],
  );

  const handleDrawIntoSpace = useCallback(
    (
      sourceId: string,
      position: { x: number; y: number },
      sourceProperty?: string,
      reverse = false,
    ) => {
      pendingDrawFocus.current = {
        sourceId,
        nodeIds: new Set(nodeByIdRef.current.keys()),
        reverse,
      };
      if (
        edgeMode === "properties" &&
        callbacks.onNodeCreateRequest?.({
          sourceNodeId: sourceId,
          position,
          sourceProperty,
          reverse,
        }) === true
      )
        return;
      if (sourceProperty !== undefined || reverse) {
        pendingDrawFocus.current = null;
        return;
      }
      callbacks.onNodeCreate?.({
        type: "text",
        sourceNodeId: sourceId,
        position,
        isArrayMode: isArrayNodeModeRef.current,
      });
    },
    [callbacks, edgeMode],
  );

  const drawMode =
    !config.readOnly && isEdgeHandlesEnabled && config.edgeHandles !== false;
  const backgroundPattern =
    backgroundVariant === "transparent" ? "none" : backgroundVariant;

  return (
    <DotPatternBackground
      pattern={backgroundPattern}
      backgroundColor={effectiveBgColor}
    >
      <Box
        ref={containerRef}
        tabIndex={0}
        padding={0}
        width="100%"
        height="100%"
        flex={1}
        position="relative"
      >
        <Canvas
          nodes={canvasNodes}
          edges={canvasEdges}
          direction={layoutDirection}
          layered={config.layout === "layered"}
          nodeAlignment={nodeAlignment}
          onContainerCollapse={(id) => {
            callbacks.onNodeCollapse?.(id, true);
            callbacks.onNodeViewToggle?.(id);
          }}
          selectedNodeIds={selectedNodeIds}
          selectedEdgeId={selectedEdgeId}
          edgeMode={edgeMode}
          compactPropertyLayout={compactPropertyLayout}
          edgeType={config.edgeType}
          edgeRadius={edgeRadius}
          customEdgeTypes={config.customEdgeTypes}
          edgeReveal={config.disableAnimations ? undefined : config.edgeReveal}
          rankSep={rankSep}
          edgeSep={edgeSep}
          nodeGridSpacing={config.nodeGridSpacing}
          nodeGridConnections={config.nodeGridConnections}
          initialNodeGrid={config.nodeGrid}
          spacingFactor={spacingFactor}
          compactSpacingScale={spacing}
          layoutDebounce={layoutDebounce}
          isPerformanceMode={isPerformanceMode}
          minZoom={config.minZoom ?? 0.01}
          maxZoom={config.maxZoom ?? 1.5}
          initialViewport={initialViewport}
          fixedNodePositions={config.fixedNodePositions}
          onFixedNodePositionsChange={callbacks.onFixedNodePositionsChange}
          fitOnInit={
            !config.initialViewport &&
            !(config.nodeGrid?.enabled && config.nodeGrid.options.fill)
          }
          readOnly={!!config.readOnly}
          containerStyle={containerStyle}
          lineColor={edgeColor ? lineColor : connectorColor}
          drawMode={drawMode}
          drawHandles={!config.readOnly && config.edgeHandles !== false}
          dragMode={isDragMode}
          multiSelect={!!isMultiSelectMode}
          onInit={handleInit}
          onLayoutComplete={(currentEngine) => {
            callbacks.onLayoutComplete?.(currentEngine);
            const connection = pendingEdgeFocus.current;
            if (connection) {
              if (
                !nodeByIdRef.current.has(connection.source) ||
                !nodeByIdRef.current.has(connection.target)
              )
                pendingEdgeFocus.current = null;
              else if (
                edges.some(
                  ({ data }) =>
                    data.source === connection.source &&
                    data.target === connection.target &&
                    !connection.edgeIds.has(data.id),
                ) &&
                currentEngine.getNodeBox(connection.source) &&
                currentEngine.getNodeBox(connection.target)
              ) {
                pendingEdgeFocus.current = null;
                currentEngine.focusConnections(connection.source);
              }
            }
            const pending = pendingDrawFocus.current;
            if (!pending) return;
            if (!nodeByIdRef.current.has(pending.sourceId)) {
              pendingDrawFocus.current = null;
              return;
            }
            const added = nodes.filter(
              (node) => !pending.nodeIds.has(node.data.id),
            );
            const connected = added.filter((node) =>
              edges.some(
                ({ data }) =>
                  (data.source === pending.sourceId &&
                    data.target === node.data.id) ||
                  (data.target === pending.sourceId &&
                    data.source === node.data.id),
              ),
            );
            if (
              !connected.length ||
              connected.some((node) => !currentEngine.getNodeBox(node.data.id))
            )
              return;
            pendingDrawFocus.current = null;
            currentEngine.focusBranch(
              pending.reverse ? connected[0].data.id : pending.sourceId,
            );
          }}
          onNodeGridModeChange={setNodeGridOptions}
          onNodeGridZoomOut={callbacks.onNodeGridZoomOut}
          onNodeGridDrop={callbacks.onNodeGridDrop}
          onNodeParentChange={callbacks.onNodeParentChange}
          animateViewport={config.animateViewport}
          disableAnimations={config.disableAnimations}
          onViewportChange={handleViewportChange}
          onBackgroundTap={handleBackgroundTap}
          onBoxSelect={handleBoxSelect}
          onEdgeSelect={handleEdgeSelect}
          onContainerSelect={handleContainerSelect}
          onEdgeDraw={handleEdgeDraw}
          onDrawIntoSpace={handleDrawIntoSpace}
        />
      </Box>
    </DotPatternBackground>
  );
};

export default memo(FlowView);
