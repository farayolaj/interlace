import {
  ContentTypeRegistry,
  ensureInterlaceStyles,
  type InterlaceTheme,
  RenderState,
  SerializedInteractiveMediaDocument,
  supportsQuality,
  themeToCssVariables,
  VideoAdapter,
} from "@interlacejs/core";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useInteractiveMedia } from "../hooks/use-interactive-media";
import { COLORS, RADIUS, SPACE, TYPE } from "../tokens";
import { type AnchorStrings } from "./anchor";
import { BlockingOverlay } from "./blocking-overlay";
import { ContentErrorBoundary } from "./content-error-boundary";
import { OverlayLayer } from "./overlay-layer";
import { QualityControl, type QualityControlStrings } from "./quality-control";

/** UI strings of the player (English defaults). */
export type InteractiveVideoPlayerStrings = QualityControlStrings &
  AnchorStrings;

export interface InteractiveVideoPlayerProps {
  adapter: VideoAdapter;
  document: SerializedInteractiveMediaDocument;
  registry: ContentTypeRegistry;
  onError?: (error: Error) => void;
  /**
   * Optional theme overrides, applied as `--interlace-*` CSS variables on
   * the player's root so they reach overlays and content. The same
   * variables can be set from host CSS instead.
   */
  theme?: InterlaceTheme;
  /** Extra class name for the player's root element. */
  className?: string;
  /**
   * Show the built-in quality control (top-right of the video frame) when
   * the adapter supports quality and reports at least two levels.
   * Defaults to true.
   */
  showQualityControl?: boolean;
  /** Overrides for the player's UI strings. */
  strings?: Partial<InteractiveVideoPlayerStrings>;
  /**
   * IDs of items the viewer completed in an earlier session. They can be
   * answered again, but seeking past them never snaps back and blocking
   * ones show Skip.
   */
  previouslyCompletedIds?: string[];
  /**
   * Seconds to start playback from (e.g. the editor preview starting near
   * the playhead). Applied once the video has metadata, as a programmatic
   * seek, so earlier blocking content does not snap it back.
   */
  startAt?: number;
}

/**
 * InteractiveVideoPlayer - top-level React component for interactive video playback.
 * Integrates:
 * - useInteractiveMedia hook for runtime state management
 * - OverlayLayer for anchor and completed tag rendering
 * - BlockingOverlay for interactive content modals
 * - ContentErrorBoundary for error handling
 */
export const InteractiveVideoPlayer: React.FC<InteractiveVideoPlayerProps> = ({
  adapter,
  document: doc,
  registry,
  onError,
  theme,
  className,
  showQualityControl = true,
  strings,
  previouslyCompletedIds,
  startAt,
}) => {
  const [renderState, setRenderState] = useState<RenderState>({
    visibleAnchorIds: [],
    completedTagIds: [],
    openedContentIds: [],
  });
  const [activeContentId, setActiveContentId] = useState<string | null>(null);
  // Completing lifecycle: after an item completes, the overlay stays mounted
  // showing the completion surface + Continue until the user acknowledges it
  // (Continue resumes playback and unmounts the overlay).
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [completingScore, setCompletingScore] = useState<number | undefined>(
    undefined,
  );
  const lastAutoOpenedBlockingIdRef = useRef<string | null>(null);

  useEffect(() => {
    ensureInterlaceStyles();
  }, []);

  const { controller, items, initialized, error } = useInteractiveMedia({
    adapter,
    document: doc,
    registry,
    onRenderStateChange: setRenderState,
    onError,
    previouslyCompletedIds,
  });

  // Start from `startAt` once: seeking through the adapter is programmatic,
  // so the controller moves its baseline instead of snapping back.
  const startedAtRef = useRef(false);
  useEffect(() => {
    if (!initialized || startedAtRef.current) return;
    if (startAt === undefined || !(startAt > 0)) return;
    // Adapters have no metadata event: wait for a known duration.
    let frame = 0;
    const trySeek = () => {
      const duration = adapter.getDuration();
      if (Number.isFinite(duration) && duration > 0) {
        startedAtRef.current = true;
        adapter.seek(Math.min(startAt, duration));
        return;
      }
      frame = requestAnimationFrame(trySeek);
    };
    trySeek();
    return () => cancelAnimationFrame(frame);
  }, [initialized, adapter, startAt]);

  const handleAnchorClick = useCallback(
    (contentId: string) => {
      adapter.pause();
      setActiveContentId(contentId);
    },
    [adapter],
  );

  // Auto-open the blocking overlay when the controller pauses for blocking
  // content. The ref guard keeps a manually closed overlay closed instead of
  // reopening it on every render state update; the ref re-arms when the
  // controller leaves the blocking frame (scrub, settle, or completion), so
  // re-seeking a dismissed hook re-opens it instead of leaving the player
  // stuck with a paused video and no overlay.
  useEffect(() => {
    const blockingId = renderState.activeBlockingContentId;
    if (blockingId && blockingId !== lastAutoOpenedBlockingIdRef.current) {
      lastAutoOpenedBlockingIdRef.current = blockingId;
      setActiveContentId(blockingId);
    } else if (!blockingId && lastAutoOpenedBlockingIdRef.current) {
      lastAutoOpenedBlockingIdRef.current = null;
    }
  }, [renderState.activeBlockingContentId]);

  // Keep playback paused while content is on screen. Play can be started
  // from outside the player: native controls resume playback when a timeline
  // scrub is released, even after a snap-back paused the video. Continue and
  // Skip clear the ref before resuming, since their state updates land later.
  const overlayShowingRef = useRef(false);
  overlayShowingRef.current = (activeContentId ?? completingId) !== null;
  useEffect(
    () =>
      adapter.on("play", () => {
        if (overlayShowingRef.current) adapter.pause();
      }),
    [adapter],
  );

  const handleContentComplete = useCallback(
    (score?: number) => {
      if (!controller || !activeContentId) return;
      const item = (items ?? []).find((it) => it.getId() === activeContentId);
      item?.complete(score ?? 0);
      // Enter the completing lifecycle: the overlay swaps to a completion
      // surface with a Continue button. Playback stays PAUSED until the
      // user acknowledges completion and resumes via Continue.
      setCompletingScore(score ?? 0);
      setCompletingId(activeContentId);
      setActiveContentId(null);
    },
    [controller, items, activeContentId],
  );

  // Continue-gated resume: unmount the completion surface and resume
  // playback. This is the ONLY exit from the completing state.
  const handleContinueAfterCompletion = useCallback(() => {
    setCompletingId(null);
    setCompletingScore(undefined);
    overlayShowingRef.current = false;
    void adapter.play();
  }, [adapter]);

  if (error) {
    return (
      <div
        style={{
          padding: `${SPACE[4]}px`,
          color: COLORS.errorText,
          backgroundColor: COLORS.errorBg,
          border: `1px solid ${COLORS.errorBorder}`,
          borderRadius: `${RADIUS.md}`,
          fontSize: TYPE.md,
          lineHeight: 1.5,
        }}
      >
        <strong>Player Error:</strong> {error.message}
      </div>
    );
  }

  if (!initialized || !controller) {
    return (
      <div
        style={{
          padding: `${SPACE[4]}px`,
          color: COLORS.textMuted,
          fontSize: TYPE.md,
        }}
      >
        Loading player…
      </div>
    );
  }

  // Controller stores plain ContentInstance[]; overlay components expect
  // { content, hook } pairs.
  const overlayItems = (items ?? []).map((content) => ({
    content,
    hook: content.getHook(),
  }));
  // The overlay renders for the active content, or the completing content
  // while the completion surface is showing.
  const overlayContentId = activeContentId ?? completingId;
  const activeItem = overlayItems.find(
    (item) => item.content.getId() === overlayContentId,
  );
  const activeContentType = activeItem
    ? registry.get(activeItem.content.getContentTypeId())
    : undefined;

  return (
    <ContentErrorBoundary onError={onError}>
      <div
        className={["interlace-player", className].filter(Boolean).join(" ")}
        style={{
          ...themeToCssVariables(theme),
          position: "relative",
          width: "100%",
          height: "100%",
        }}
      >
        <OverlayLayer
          renderState={renderState}
          items={overlayItems}
          onAnchorClick={handleAnchorClick}
          onAnchorDismiss={(id) => controller.dismissAnchor(id)}
          adapter={adapter}
          anchorStrings={strings}
          openContentId={
            activeItem?.hook.type === "non-blocking" ? overlayContentId : null
          }
        >
          {/* Hidden while content covers the video. */}
          {showQualityControl && !activeItem && supportsQuality(adapter) && (
            <QualityControl adapter={adapter} strings={strings} />
          )}
        </OverlayLayer>

        {activeItem && activeContentType && (
          <BlockingOverlay
            content={activeItem.content}
            contentType={activeContentType}
            onSkip={() => {
              // Skipping declines the hook for this viewing (the item is
              // marked skipped; per the controller the anchor can be
              // taken again on re-approach) and closes the overlay.
              const item = (items ?? []).find(
                (it) => it.getId() === overlayContentId,
              );
              item?.skip();
              setActiveContentId(null);
              overlayShowingRef.current = false;
              void adapter.play();
            }}
            onContentComplete={handleContentComplete}
            onContinue={handleContinueAfterCompletion}
            completing={
              completingId !== null && completingId === overlayContentId
            }
            completingScore={completingScore}
            allowSkip={controller.wasPreviouslyCompleted(
              activeItem.content.getId(),
            )}
            // Opened from an anchor: show it where the anchor was docked.
            dock={
              activeItem.hook.type === "non-blocking"
                ? (activeItem.hook.dock ?? "bottom")
                : undefined
            }
          />
        )}
      </div>
    </ContentErrorBoundary>
  );
};
