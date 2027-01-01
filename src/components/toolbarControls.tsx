import { IconButton, Portal, Tooltip, chakra } from "@chakra-ui/react";
import { startCase } from "lodash";
import {
  Children,
  Fragment,
  cloneElement,
  createContext,
  forwardRef,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { PiCaretUp, PiCheck, PiXLight } from "react-icons/pi";
import { FiSearch } from "react-icons/fi";
import { getInteractionSurface } from "../theme/interactionShadow";
import { getChakraColorHex } from "../theme/colorUtils";
import { useCustomColors } from "../theme/useCustomColors";
import { useFlowDiagramContext } from "./FlowDiagramContext";
import DynamicIcon from "../utils/DynamicIcon";
import { isIconImage } from "../utils/iconSources";
import { PanelDragHandle } from "./PanelDragHandle";
import { useRecentToolbarAction } from "./RecentToolbarAction";

export const TooltipPortalContext = createContext<
  { current: HTMLElement | null } | undefined
>(undefined);

export function ToolbarTooltip({
  label,
  children,
  interactive = false,
}: {
  label: ReactNode;
  children: React.ReactElement;
  interactive?: boolean;
}) {
  const portalContainer = useContext(TooltipPortalContext);
  const { background, border, colorText } = useCustomColors();
  const [open, setOpen] = useState(false);
  const child = children as React.ReactElement<{
    title?: string;
    onClick?: (event: ReactMouseEvent<HTMLElement>) => void;
    onBlur?: (event: ReactFocusEvent<HTMLElement>) => void;
  }>;
  // Wrap the trigger so the tooltip can control its open state while still
  // forwarding the child's own handlers and native title fallback.
  const trigger = cloneElement(child, {
    title: child.props.title ?? (typeof label === "string" ? label : undefined),
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      child.props.onClick?.(event);
      // Touch devices have no hover, so tapping toggles the tooltip; actions
      // with their own click handler close it instead of toggling.
      const touch = window.matchMedia("(hover: none), (pointer: coarse)").matches;
      setOpen((current) => (child.props.onClick ? false : touch ? !current : false));
    },
    onBlur: (event: ReactFocusEvent<HTMLElement>) => {
      child.props.onBlur?.(event);
      setOpen(false);
    },
  });
  // Chakra v2 exposes Tooltip as a component rather than a namespace; fall
  // back to that legacy API when the v3 Tooltip.Root parts are unavailable.
  if (!Tooltip.Root) {
    const LegacyTooltip = Tooltip as unknown as React.ComponentType<{
      label: string;
      placement: "top";
      fontSize: "xs";
      borderRadius: string;
      children: React.ReactElement;
    }>;
    return (
      <LegacyTooltip
        label={typeof label === "string" ? label : ""}
        placement="top"
        fontSize="xs"
        borderRadius="15px"
      >
        {trigger}
      </LegacyTooltip>
    );
  }

  // Chakra v3 tooltip: render the content in a portal so it escapes clipped
  // containers, and style it with the diagram's custom colors.
  return (
    <Tooltip.Root open={open} onOpenChange={(details) => setOpen(details.open)} interactive={interactive} positioning={{ placement: "top" }}>
      <Tooltip.Trigger asChild>{trigger}</Tooltip.Trigger>
      <Portal container={portalContainer}>
        <Tooltip.Positioner zIndex={10000}>
          <Tooltip.Content
            style={{
              background: getChakraColorHex(background),
              color: getChakraColorHex(colorText),
              border: `1px solid ${getChakraColorHex(border)}`,
              borderRadius: 8,
              boxShadow: "none",
              fontFamily: "inherit",
              fontSize: 12,
              fontWeight: 400,
              lineHeight: 1.4,
              padding: "8px 10px",
            }}
          >
            {label}
          </Tooltip.Content>
        </Tooltip.Positioner>
      </Portal>
    </Tooltip.Root>
  );
}

export function ToolbarDivider() {
  const { border } = useCustomColors();
  const { colorMode } = useFlowDiagramContext();
  return (
    <chakra.span
      role="separator"
      aria-orientation="vertical"
      display="block"
      flexShrink={0}
      w="1px"
      h="20px"
      mx="4px"
      bg={colorMode === "dark" ? border : "gray.300"}
    />
  );
}

export function ToolbarSelect({
  children,
  value,
  onValueChange,
  disabled,
  style,
  title,
  icon,
  popupContent,
  footer,
  pinned = false,
  draggable = false,
  open: requestedOpen,
  onOpenChange,
  labelCase = "title",
  filterable = false,
  "aria-label": label,
  ...triggerProps
}: {
  children: ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  style?: CSSProperties;
  title?: string;
  icon?: ReactNode;
  popupContent?: ReactNode;
  footer?: ReactNode;
  pinned?: boolean;
  draggable?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  labelCase?: "title" | "preserve";
  filterable?: boolean;
  "aria-label": string;
} & Pick<
  React.ComponentProps<"button">,
  "id" | "aria-required" | "aria-invalid" | "aria-describedby"
>) {
  const { colorMode } = useFlowDiagramContext();
  const { background, border, colorText, colorInactive } = useCustomColors();
  const dark = colorMode === "dark";
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const remember = useRecentToolbarAction(
    <ToolbarSelect
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      style={style}
      title={title}
      icon={icon}
      popupContent={popupContent}
      footer={footer}
      pinned={pinned}
      draggable={draggable}
      labelCase={labelCase}
      aria-label={label}
    >
      {children}
    </ToolbarSelect>,
    !!icon,
  );
  useLayoutEffect(() => {
    const panel = menu.current!;
    const wasOpen = panel.matches(":popover-open");
    const focused =
      document.activeElement instanceof HTMLElement &&
      panel.contains(document.activeElement)
        ? document.activeElement
        : null;
    const scroll = [panel, ...panel.querySelectorAll<HTMLElement>("*")]
      .filter((element) => element.scrollTop || element.scrollLeft)
      .map((element) => ({
        element,
        top: element.scrollTop,
        left: element.scrollLeft,
      }));
    const mode = pinned ? "manual" : "auto";
    if (panel.getAttribute("popover") !== mode)
      panel.setAttribute("popover", mode);
    if (wasOpen) {
      panel.showPopover();
      if (!pinned && panel.dataset.flowPanelMoved) {
        delete panel.dataset.flowPanelMoved;
        position();
      }
      focused?.focus({ preventScroll: true });
      for (const { element, top, left } of scroll) {
        element.scrollTop = top;
        element.scrollLeft = left;
      }
    }
    const toggle = (event: Event) => {
      const next = (event as ToggleEvent).newState === "open";
      setOpen(next);
      if (!next) setQuery("");
      onOpenChange?.(next);
    };
    panel.addEventListener("toggle", toggle);
    return () => panel.removeEventListener("toggle", toggle);
  }, [pinned, onOpenChange]);
  const options = Children.toArray(children)
    .filter(isValidElement)
    .map((child) => {
      const props = child.props as {
        value: string;
        children: ReactNode;
        disabled?: boolean;
        description?: string;
        badge?: string;
        group?: string;
        icon?: string;
      };
      return {
        value: String(props.value),
        label:
          typeof props.children === "string" && labelCase === "title"
            ? startCase(props.children)
            : props.children,
        description: props.description,
        badge: props.badge,
        disabled: props.disabled,
        group: props.group,
        icon: props.icon,
      };
    });
  // Dividers only make sense for rich (title + subtitle) lists such as
  // integration endpoints; plain option lists stay borderless.
  const divided = options.some((option) => option.description);
  const searchable = filterable && !popupContent;
  const visible =
    searchable && query.trim()
      ? options.filter((option) =>
          [option.label, option.description]
            .map((value) => (typeof value === "string" ? value : ""))
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        )
      : options;
  const close = () => {
    setQuery("");
    menu.current?.hidePopover();
  };
  const position = () => {
    const anchor = trigger.current?.getBoundingClientRect();
    const panel = menu.current;
    if (!anchor || !panel) return;
    const cap = (height: number) => Math.max(60, height);
    // Native [popover] UA styles set inset: 0 and auto margins; clear the
    // right/bottom edges and fit the height to content so Safari retracts the
    // pane to its content instead of stretching to the viewport.
    panel.style.right = "auto";
    panel.style.bottom = "auto";
    panel.style.height = "fit-content";
    if (pinned && panel.dataset.flowPanelMoved) return;
    if (pinned) {
      // Pinned panels dock top-left under the toolbar (next to the logo) until
      // the user drags them; the drag position is then restored on next open.
      panel.style.maxHeight = `${cap(window.innerHeight - 108)}px`;
      panel.style.left = "20px";
      panel.style.top = "84px";
      return;
    }
    if (trigger.current?.closest("[popover]")) {
      const below = window.innerHeight - anchor.bottom - 16;
      const above = anchor.top - 16;
      panel.style.maxHeight = `${cap(Math.max(below, above))}px`;
      const bounds = panel.getBoundingClientRect();
      panel.style.left = `${Math.max(12, Math.min(anchor.right - bounds.width, window.innerWidth - bounds.width - 12))}px`;
      panel.style.top = `${Math.max(12, bounds.height <= below ? anchor.bottom + 4 : anchor.top - bounds.height - 4)}px`;
      return;
    }
    if (trigger.current?.closest("dialog")) {
      const below = window.innerHeight - anchor.bottom - 16;
      const above = anchor.top - 16;
      panel.style.maxHeight = `${cap(Math.max(below, above))}px`;
      const bounds = panel.getBoundingClientRect();
      panel.style.left = `${Math.max(12, Math.min(anchor.left, window.innerWidth - bounds.width - 12))}px`;
      panel.style.top = `${Math.max(12, bounds.height <= below ? anchor.bottom + 4 : anchor.top - bounds.height - 4)}px`;
      return;
    }
    const toolbar = trigger.current
      ?.closest("[data-flow-toolbar-scroll]")
      ?.parentElement?.getBoundingClientRect();
    const verticalAnchor = toolbar ?? anchor;
    panel.style.maxHeight = `${cap(Math.max(verticalAnchor.top - 40, window.innerHeight - verticalAnchor.bottom - 40))}px`;
    const bounds = panel.getBoundingClientRect();
    panel.style.left = `${Math.max(12, Math.min(Math.max(toolbar?.left ?? 12, anchor.right - bounds.width), (toolbar?.right ?? window.innerWidth - 12) - bounds.width, window.innerWidth - bounds.width - 12))}px`;
    panel.style.top = `${Math.max(12, verticalAnchor.top >= bounds.height + 36 ? verticalAnchor.top - bounds.height - 24 : Math.min(verticalAnchor.bottom + 24, window.innerHeight - bounds.height - 12))}px`;
  };
  const storedPosition = () => {
    try {
      return localStorage.getItem(`flow:panel-position:${label}`);
    } catch {
      return null;
    }
  };
  const show = () => {
    if (disabled) return;
    // Clear the moved flag so the panel re-docks — unless the user dragged it
    // before, in which case the persisted position is restored instead.
    if (
      menu.current &&
      !menu.current.matches(":popover-open") &&
      !storedPosition()
    )
      delete menu.current.dataset.flowPanelMoved;
    menu.current?.showPopover();
    position();
    const input = menu.current?.querySelector<HTMLInputElement>("input");
    if (input) {
      input.focus({ preventScroll: true });
      return;
    }
    const items = menu.current?.querySelectorAll<HTMLButtonElement>(
      '[role="option"]:not(:disabled)',
    );
    const selected = menu.current?.querySelector<HTMLButtonElement>(
      '[aria-selected="true"]:not(:disabled)',
    );
    (selected ?? items?.[0])?.focus();
  };
  useLayoutEffect(() => {
    if (requestedOpen === undefined) return;
    if (requestedOpen) show();
    else close();
  }, [requestedOpen]);
  useEffect(() => {
    if (!open) return;
    if (disabled) {
      close();
      return;
    }
    // Pinning docks the panel (top-left, next to the logo) right away.
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open, disabled, pinned]);
  const surface = `var(--chakra-colors-${background.replace(".", "-")})`;
  return (
    <>
      <ToolbarTooltip label={title ?? label}>
        <chakra.button
          {...triggerProps}
          ref={trigger}
          type="button"
          role="combobox"
          data-flow-select-icon={icon ? "" : undefined}
          aria-label={label}
          title={title ?? label}
          aria-haspopup={popupContent ? "dialog" : "listbox"}
          aria-expanded={open}
          aria-controls={id}
          disabled={disabled}
          h="30px"
          w="160px"
          px="6px"
          fontSize="12px"
          border="none"
          borderRadius="4px"
          bg="transparent"
          color={icon ? colorInactive : colorText}
          display="flex"
          alignItems="center"
          justifyContent={icon ? "center" : "space-between"}
          gap={2}
          style={style}
          onClick={() => {
            remember();
            open ? close() : show();
          }}
          onKeyDown={(event) => {
            if (["ArrowDown", "ArrowUp"].includes(event.key)) {
              event.preventDefault();
              show();
            }
          }}
        >
          {icon ?? (
            <>
              <span
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {options.find((option) => option.value === value)?.label ??
                  value}
              </span>
              <PiCaretUp size={16} style={{ flexShrink: 0 }} />
            </>
          )}
        </chakra.button>
      </ToolbarTooltip>
      <chakra.div
        ref={menu}
        id={id}
        data-flow-select-pinned={pinned ? "" : undefined}
        data-flow-floating-panel={draggable && pinned ? "" : undefined}
        role={popupContent ? "dialog" : "listbox"}
        aria-label={label}
        position="fixed"
        m={0}
        p={2}
        minW="180px"
        maxW="min(360px, calc(100vw - 24px))"
        gridTemplateColumns={
          footer && popupContent ? "minmax(0, 1fr)" : undefined
        }
        gridTemplateRows={
          footer && popupContent
            ? `${draggable && pinned ? "auto " : ""}minmax(0, 1fr) auto`
            : undefined
        }
        overflowY={footer && popupContent ? "hidden" : "auto"}
        bg={background}
        color={colorText}
        borderRadius="30px"
        css={{
          "&:popover-open": {
            display: footer && popupContent ? "grid" : undefined,
          },
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
          '& [role="option"]': menuItemCorners,
          '& details [role="option"]:first-child': {
            borderTopLeftRadius: "4px",
            borderTopRightRadius: "4px",
          },
          ...getInteractionSurface(
            surface,
            `var(--chakra-colors-${(dark ? border : "gray.300").replace(".", "-")})`,
          ),
        }}
        onKeyDown={(event) => {
          if (
            event.target instanceof HTMLInputElement &&
            !["Escape", "ArrowDown", "ArrowUp"].includes(event.key)
          )
            return;
          if (popupContent && !["Escape", "Tab"].includes(event.key)) return;
          const items = [
            ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
              '[role="option"]:not(:disabled), [data-flow-menu-action]:not(:disabled)',
            ),
          ];
          const index = items.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? items.length - 1
                  : (index +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      items.length) %
                    items.length;
            items[next]?.focus();
          } else if (event.key === "Escape" || event.key === "Tab") {
            if (event.key === "Tab" && pinned) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
            }
            close();
            trigger.current?.focus();
          } else if (event.key.length === 1 && event.key !== " ") {
            items
              .find(
                (item, itemIndex) =>
                  itemIndex > index &&
                  item.textContent
                    ?.toLowerCase()
                    .startsWith(event.key.toLowerCase()),
              )
              ?.focus();
          }
        }}
      >
        {draggable && pinned && <PanelDragHandle label={label} />}
        {popupContent ?? (
          <>
            {searchable && (
              <chakra.div
                position="sticky"
                top={0}
                zIndex={2}
                bg={background}
                mb={2}
              >
                <chakra.div
                  position="absolute"
                  left={3}
                  top="50%"
                  transform="translateY(-50%)"
                  color={dark ? "gray.400" : "gray.500"}
                  pointerEvents="none"
                >
                  <FiSearch size={14} />
                </chakra.div>
                <chakra.input
                  type="search"
                  aria-label={`Filter ${label}`}
                  placeholder="Search..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  pl={9}
                  style={{ paddingLeft: 36 }}
                  pr={3}
                  py={2}
                  w="100%"
                  fontSize="sm"
                  border="1px solid"
                  borderColor={dark ? "gray.800" : "gray.200"}
                  borderRadius="4px"
                  bg={dark ? "gray.700" : "white"}
                  color={colorText}
                  _focus={{ outline: "none", boxShadow: "none" }}
                  _placeholder={{ color: dark ? "gray.400" : "gray.500" }}
                />
              </chakra.div>
            )}
            {visible.length ? (
              visible.map((option, index) => (
                <Fragment key={option.value}>
                  {option.group &&
                    option.group !== visible[index - 1]?.group && (
                      <chakra.div
                        role="presentation"
                        px={3}
                        pt={index ? 3 : 0}
                        pb={1}
                        fontSize="11px"
                        fontWeight={600}
                        letterSpacing="0.08em"
                        textTransform="uppercase"
                        opacity={0.55}
                      >
                        {option.group}
                      </chakra.div>
                    )}
                  <chakra.button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={option.value === value}
                    disabled={option.disabled}
                    tabIndex={-1}
                    display="flex"
                    alignItems="center"
                    gap={3}
                    px={3}
                    py={2}
                    w="100%"
                    fontSize="sm"
                    textAlign="left"
                    bg="transparent"
                    color={colorText}
                    title={option.description}
                    _hover={{ bg: dark ? "whiteAlpha.100" : "blackAlpha.50" }}
                    _focusVisible={{
                      bg: dark ? "whiteAlpha.100" : "blackAlpha.50",
                    }}
                    {...(divided && {
                      _notLast: {
                        borderBottom: "1px solid",
                        borderColor: dark ? "whiteAlpha.100" : "blackAlpha.100",
                      },
                    })}
                    onClick={() => {
                      if (!pinned) {
                        close();
                        trigger.current?.focus();
                      }
                      onValueChange(option.value);
                    }}
                  >
                    {option.icon && (
                      <span
                        aria-hidden="true"
                        style={{ display: "flex", flexShrink: 0 }}
                      >
                        <DynamicIcon
                          name={option.icon}
                          size={isIconImage(option.icon) ? 32 : 18}
                          style={{ objectFit: "cover", borderRadius: "50%" }}
                        />
                      </span>
                    )}
                    <span
                      style={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        gap: 1,
                        minWidth: 0,
                      }}
                    >
                      <span
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <span style={{ flexShrink: 0 }}>{option.label}</span>
                        {option.badge && (
                          <span
                            data-option-badge=""
                            style={{
                              flexShrink: 0,
                              fontSize: 10,
                              lineHeight: 1.4,
                              padding: "1px 6px",
                              borderRadius: 999,
                              border: "1px solid currentColor",
                              opacity: 0.8,
                              textTransform: "uppercase",
                              letterSpacing: "0.04em",
                            }}
                          >
                            {option.badge}
                          </span>
                        )}
                      </span>
                      {option.description && (
                        <span
                          style={{
                            display: "block",
                            maxWidth: "100%",
                            minWidth: 0,
                            opacity: 0.55,
                            fontSize: 11,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {option.description}
                        </span>
                      )}
                    </span>
                    <PiCheck
                      size={16}
                      color={`var(--chakra-colors-${colorText.replace(".", "-")})`}
                      aria-hidden="true"
                      style={{
                        flexShrink: 0,
                        visibility:
                          option.value === value ? "visible" : "hidden",
                      }}
                    />
                  </chakra.button>
                </Fragment>
              ))
            ) : (
              <chakra.div px={3} py={2} fontSize="sm" opacity={0.55}>
                No matches
              </chakra.div>
            )}
          </>
        )}
        {footer}
      </chakra.div>
    </>
  );
}

export const menuItemCorners = {
  borderRadius: "4px",
  "&:first-child": {
    borderTopLeftRadius: "22px",
    borderTopRightRadius: "22px",
  },
  "&:last-child": {
    borderBottomLeftRadius: "22px",
    borderBottomRightRadius: "22px",
  },
};

export const ToolbarIconButton = forwardRef<
  HTMLButtonElement,
  React.ComponentProps<typeof IconButton> & {
    icon: React.ReactElement;
    rememberAction?: boolean;
  }
>(function ToolbarIconButtonImpl(
  { icon, rememberAction = true, ...props },
  ref,
) {
  const { colorMode } = useFlowDiagramContext();
  const recentProps = Object.fromEntries(
    Object.entries(props).filter(
      ([key]) =>
        key !== "id" &&
        key !== "aria-describedby" &&
        !key.startsWith("data-") &&
        !/^on(Pointer|Mouse|Focus|Blur)/.test(key),
    ),
  );
  const remember = useRecentToolbarAction(
    <ToolbarTooltip
      label={props.title ?? props["aria-label"] ?? "Last used action"}
    >
      <ToolbarIconButton {...recentProps} icon={icon} />
    </ToolbarTooltip>,
    rememberAction && !!props.onClick,
  );
  return (
    <IconButton
      ref={ref}
      _hover={{ bg: colorMode === "dark" ? "whiteAlpha.100" : "blackAlpha.50" }}
      title={props.title ?? props["aria-label"]}
      {...props}
      onClick={(event) => {
        remember();
        props.onClick?.(event);
      }}
    >
      {icon}
    </IconButton>
  );
});

export const ToolbarCloseButton = forwardRef<
  HTMLButtonElement,
  Omit<React.ComponentProps<typeof IconButton>, "children">
>(function ToolbarCloseButton(props, ref) {
  const { themeColor } = useFlowDiagramContext();
  return (
    <ToolbarTooltip label="Close">
      <ToolbarIconButton
        ref={ref}
        size="sm"
        variant="plain"
        bg="transparent"
        _hover={{ bg: "transparent", color: themeColor }}
        color={themeColor}
        focusRingColor={themeColor}
        {...props}
        aria-label={props["aria-label"] ?? "Close selection tools"}
        icon={<PiXLight size={20} aria-hidden="true" />}
      />
    </ToolbarTooltip>
  );
});
