import { Box, Flex, Icon } from "@chakra-ui/react";
import { PiCircleFill } from "react-icons/pi";
import { useFlowDiagramContext } from "../components/FlowDiagramContext";
import {
  ToolbarIconButton,
  ToolbarTooltip,
} from "../components/toolbarControls";
import DynamicIcon from "../utils/DynamicIcon";
import { EditableLabel } from "./EditableLabel";
import { formatHeaderTitle } from "./objectViewTheme";

export function ObjectNodeHeader({
  headerContent,
  headerTitle,
  hasContent,
  data,
  icon,
  colors,
  hasConfig,
  id,
  isActive,
  isHovered,
  isEditing,
  onSelect,
  onEditStart,
  onEditEnd,
  props,
  objVisible,
  setObjVisible,
  onShowNativeIcon,
}) {
  const { callbacks, colorMode } = useFlowDiagramContext();
  if (
    hasContent &&
    !objVisible &&
    data.label === "" &&
    (data.config?.contentFormat === "html" ||
      data.config?.contentFormat === "jsx")
  )
    return null;
  const showIcon = props.onShowIcon ?? onShowNativeIcon;
  const toggleLabel = showIcon
    ? "Show icon"
    : objVisible
      ? "Show content"
      : "Show properties";

  // Generated responses are headerless regardless of the compiled label.
  if (!headerTitle || data.config?.promptTurn?.role === "assistant") return null;
  return (
    <>
      {(headerTitle ||
        hasContent ||
        data.config?.form ||
        ((isActive || isHovered) && onShowNativeIcon)) && (
        <Flex
          justify="flex-start"
          direction="row"
          p={
            !headerTitle
              ? 4
              : hasContent || Object.entries(data.description || {}).length
                ? 8
                : 20
          }
          borderBottomWidth={headerTitle ? 1 : 0}
          {...(!headerTitle && { minH: "44px" })}
          minWidth="max-content !important"
          width="100%"
          textTransform="capitalize"
          align="center"
          textOverflow="ellipsis"
          alignItems="center"
          fontWeight="bold"
          color={colors.propertyColor}
          bgColor={headerTitle ? colors.highlightColor : "transparent"}
          borderBottomColor={
            !hasConfig && !hasContent ? "transparent" : colors.hexborderColor
          }
        >
          {!!icon && !!headerTitle && (
            <Flex mr={6} alignItems="center" flexShrink={0}>
              <DynamicIcon
                key={colors.hextextColor}
                name={icon}
                size={64}
                color={colors.hextextColor}
              />
            </Flex>
          )}
          {headerContent ?? (
            <EditableLabel
              nodeId={id}
              label={formatHeaderTitle(headerTitle)}
              color={data?.viewProps?.textColor || colors.propertyColor}
              isEditing={isEditing}
              onEditStart={onEditStart}
              onEditEnd={onEditEnd}
            />
          )}
          {(hasContent || showIcon) && (
            <Box
              ml="auto"
              pl={6}
              flexShrink={0}
              data-flow-content-toggle=""
              visibility={isActive || isHovered ? "visible" : "hidden"}
            >
              <ToolbarTooltip label={toggleLabel}>
                <ToolbarIconButton
                  aria-label={toggleLabel}
                  icon={<Icon as={PiCircleFill} boxSize={4} />}
                  variant="ghost"
                  w={12}
                  h={12}
                  minW={12}
                  color={colors.hextextColor}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (!isActive) onSelect(event);
                    if (showIcon) showIcon();
                    else setObjVisible(!objVisible);
                    callbacks.onNodeViewToggle?.(id);
                  }}
                />
              </ToolbarTooltip>
            </Box>
          )}
        </Flex>
      )}
    </>
  );
}
