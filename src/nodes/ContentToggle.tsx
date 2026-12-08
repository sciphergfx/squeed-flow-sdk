import { Box, Icon } from "@chakra-ui/react";
import { PiCircleFill } from "react-icons/pi";
import { useFlowDiagramContext } from "../components/FlowDiagramContext";
import { ToolbarIconButton, ToolbarTooltip } from "../components/toolbarControls";

/**
 * Content/icon switch for headerless nodes, positioned outside the node
 * surface (which clips) exactly like the icon-label toggle.
 */
export function ContentToggle({
  visible,
  label,
  onToggle,
}: {
  visible: boolean;
  label: string;
  onToggle: () => void;
}) {
  const { colorMode } = useFlowDiagramContext();
  return (
    <Box
      position="absolute"
      top="-34px"
      right={-20}
      zIndex={2}
      data-flow-content-toggle=""
      visibility={visible ? "visible" : "hidden"}
    >
      <ToolbarTooltip label={label}>
        <ToolbarIconButton
          aria-label={label}
          icon={<Icon as={PiCircleFill} boxSize={4} />}
          variant="ghost"
          w={12}
          h={12}
          minW={12}
          rememberAction={false}
          color={colorMode === "dark" ? "gray.100" : "gray.800"}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
        />
      </ToolbarTooltip>
    </Box>
  );
}
