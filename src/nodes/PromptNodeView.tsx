import { Box, HStack, Text } from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import { PiPaperPlaneRight, PiStopFill } from "react-icons/pi";
import { LoadingBorder } from "../components/LoadingBorder";
import { useFlowData, useFlowDiagramContext } from "../components/FlowDiagramContext";
import {
  ToolbarIconButton,
  ToolbarSelect,
  ToolbarTooltip,
} from "../components/toolbarControls";
import { getInteractionSurface } from "../theme/interactionShadow";
import { useCustomColors } from "../theme/useCustomColors";
import type { FlowDiagramNode } from "../types";
import { ObjectNodeView } from "./ObjectNodeView";
import { getColorVars } from "./objectViewTheme";

export function PromptNodeView(props: FlowDiagramNode) {
  const { callbacks, config, readOnly, themeColor, colorMode, selectedNodeIds } =
    useFlowDiagramContext();
  const { nodeById } = useFlowData();
  // Selected nodes are the prompt's context; show them in the header instead
  // of the title so the context is visible while picking.
  const contextTitles = selectedNodeIds
    .filter((id) => id !== props.data.id)
    .map((id) => nodeById.get(id)?.data?.label ?? nodeById.get(id)?.data?.id)
    .filter(Boolean);
  const { canvas, background, border, colorText } = useCustomColors();
  const colors = getColorVars(props.data, themeColor, colorMode);
  // Header divider overlay: a STATIC trace that tracks the token allowance.
  const budget = config.promptBudget?.(props.data.id);
  const budgetPct =
    budget && budget.limit > 0
      ? Math.min(100, Math.max(0, (budget.used / budget.limit) * 100))
      : undefined;
  const controller = useRef<AbortController | undefined>(undefined);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [temperature, setTemperature] = useState(1);
  const [draft, setDraft] = useState<string>();
  const content =
    typeof props.data.config?.content === "string"
      ? props.data.config.content
      : "";
  const promptText = draft ?? content;
  const canSend =
    !readOnly &&
    config.editable !== false &&
    !running &&
    !!callbacks.onPromptSubmit &&
    !!promptText.trim();
  const sendBackground = canSend ? canvas : background;
  useEffect(() => setDraft(undefined), [content]);
  useEffect(() => () => controller.current?.abort(), []);
  const run = async (prompt = promptText) => {
    if (
      controller.current ||
      readOnly ||
      config.editable === false ||
      !prompt.trim() ||
      !callbacks.onPromptSubmit
    )
      return;
    const request = new AbortController();
    controller.current = request;
    setRunning(true);
    setError("");
    try {
      await callbacks.onPromptSubmit(
        // Selected nodes are edited in place; only an empty selection branches.
        { nodeId: props.data.id, prompt, temperature, targets: selectedNodeIds.filter((id) => id !== props.data.id) },
        request.signal,
      );
    } catch (cause) {
      if (!request.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : "Prompt execution failed.",
        );
    } finally {
      if (controller.current === request) {
        controller.current = undefined;
        setRunning(false);
      }
    }
  };
  return (
    <ObjectNodeView
      {...props}
      headerContent={
        contextTitles.length ? (
          <Box
            w="100%"
            minW={0}
            overflow="hidden"
            css={{
              maskImage: "linear-gradient(to right, black calc(100% - 80px), transparent)",
              WebkitMaskImage: "linear-gradient(to right, black calc(100% - 80px), transparent)",
            }}
          >
          <Text
            fontSize="5xl"
            fontWeight="bold"
            textTransform="capitalize"
            color={colors.propertyColor ?? colors.hextextColor}
            whiteSpace="nowrap"
          >
            {contextTitles.join(" / ")}
          </Text>
          </Box>
        ) : undefined
      }
      contentProps={{
        px: 8,
        py: 6,
        minH: "120px",
        flexShrink: 0,
        overscrollBehavior: "contain",
      }}
      contentPlainText
      contentPlaceholder={
        config.nodePlaceholder?.(props.data.id, props.data) ||
        "How can I assist you?"
      }
      surfaceOverlay={
        running ? <LoadingBorder active label="Prompt running" /> : undefined
      }
      headerOverlay={
        budgetPct !== undefined ? (
          <Box
            position="relative"
            h="0"
            flexShrink={0}
            aria-hidden="true"
            data-prompt-budget=""
          >
            <Box
              position="absolute"
              left="0"
              right="0"
              top="-1px"
              h="2px"
              bg={colors.highlightColor}
            >
              <Box
                className="flow-sdk-edge-trace"
                h="100%"
                width={`${budgetPct}%`}
                style={{
                  animation: "none",
                  backgroundImage:
                    "repeating-linear-gradient(90deg, currentColor 0 6px, transparent 6px 12px)",
                  color: colors.hextextColor,
                  opacity: 0.75,
                }}
              />
            </Box>
          </Box>
        ) : undefined
      }
      onContentDraftChange={setDraft}
      onContentSubmit={
        !running && callbacks.onPromptSubmit
          ? (draft: string) => void run(draft)
          : undefined
      }
      data={{
        ...props.data,
        viewProps: { ...props.data.viewProps, containerType: "inline-size" },
        config: {
          ...props.data.config,
          content,
          contentFormat: "markdown",
          icon: props.data.config?.icon ?? "PiBrain",
        },
      }}
      footer={
        <Box
          data-prompt-controls=""
          background={colors.highlightColor}
          flexShrink={0}
          width="100%"
          pl={8}
          pr={4}
          pt={1}
          pb={4}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          css={{
            "@container (max-width: 300px)": { paddingLeft: "16px" },
            '& [role="combobox"] > svg': { width: "32px", height: "32px" },
            '& [role="option"]': { fontSize: "28px" },
            '& [role="option"] svg': { width: "32px", height: "32px" },
          }}
        >
          {error && (
            <Text role="alert" fontSize="sm" color="red.500">
              {error}
            </Text>
          )}
          <HStack justifyContent="space-between" alignItems="center" gap={3}>
            <HStack
              minW={0}
              gap={2}
              flexWrap="wrap"
              color={colors.hextextColor}
            >
              <Text fontSize="32px" lineHeight="1.15" fontWeight="bold">
                Thinking effort
              </Text>
              <ToolbarSelect
                aria-label="Thinking effort"
                value={String(temperature)}
                disabled={
                  readOnly ||
                  config.editable === false ||
                  running ||
                  !callbacks.onPromptSubmit
                }
                style={{
                  width: "176px",
                  height: "60px",
                  flexShrink: 0,
                  fontSize: "32px",
                  color: colors.hextextColor,
                }}
                onValueChange={(value) => setTemperature(Number(value))}
              >
                <option value="0">Low</option>
                <option value="1">Mid</option>
                <option value="2">Max</option>
              </ToolbarSelect>
            </HStack>
            <ToolbarTooltip
              label={
                running
                  ? "Cancel prompt"
                  : callbacks.onPromptSubmit
                    ? "Run prompt"
                    : "Prompt execution is not connected"
              }
            >
              <ToolbarIconButton
                aria-label={running ? "Cancel prompt" : "Run prompt"}
                aria-busy={running}
                variant="ghost"
                rounded="50%"
                width="80px"
                minWidth="80px"
                height="80px"
                flexShrink={0}
                mr="2px"
                bg={sendBackground}
                color={colorText}
                _hover={{ bg: sendBackground, color: colorText }}
                _active={{ bg: sendBackground }}
                css={{
                  ...getInteractionSurface(
                    `var(--chakra-colors-${sendBackground.replace(".", "-")})`,
                    `var(--chakra-colors-${border.replace(".", "-")})`,
                  ),
                  "& > svg": { width: "40px", height: "40px" },
                }}
                icon={
                  running ? (
                    <PiStopFill size={40} />
                  ) : (
                    <PiPaperPlaneRight size={40} />
                  )
                }
                disabled={
                  readOnly ||
                  config.editable === false ||
                  (!running && !canSend)
                }
                rememberAction={false}
                onClick={() =>
                  running ? controller.current?.abort() : void run()
                }
              />
            </ToolbarTooltip>
          </HStack>
        </Box>
      }
    />
  );
}
