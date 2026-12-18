import {
  type AnchorDock,
  RenderState,
  type VideoAdapter,
} from "@interlacejs/core";
import React, { useEffect, useMemo, useState } from "react";
import { Anchor, type AnchorStrings } from "./anchor";
import { EXIT_MS, motionAllowed } from "../motion";
import { CompletedTag } from "./completed-tag";

export interface OverlayLayerProps {
  renderState: RenderState;
  items: any[];
  /** The viewer opened an anchor. */
  onAnchorClick?: (contentId: string) => void;
  /**
   * The viewer closed or opened an anchor: wire it to the controller's
   * `dismissAnchor` so the anchor stays gone. The layer also hides it
   * itself until the anchor leaves the render state.
   */
  onAnchorDismiss?: (contentId: string) => void;
  /**
   * The video's adapter. When it exposes its video element, an anchor
   * docked to a side shrinks the video into the other half.
   */
  adapter?: VideoAdapter;
  anchorStrings?: Partial<AnchorStrings>;
  /**
   * Content opened from an anchor and showing now. A side-docked one keeps
   * the video in its half while open, so the content panel sits beside it.
   */
  openContentId?: string | null;
  /**
   * Player controls drawn over the video frame above the anchors (e.g. the
   * quality control). They must re-enable pointer events for themselves.
   */
  children?: React.ReactNode;
}

const SPLIT_TRANSFORM: Record<"left" | "right", string> = {
  // The anchor takes the left half: the video moves to the right half.
  left: "translateX(25%) scale(0.5)",
  right: "translateX(-25%) scale(0.5)",
};

/**
 * While an anchor is docked to a side, shrink the video into the other
 * half of the frame (the video and its controls keep their aspect ratio).
 * Needs an adapter exposing `getVideoElement()`, as the native and HLS
 * adapters do; with others the panel covers that half of the video.
 */
function useSplitVideo(
  adapter: VideoAdapter | undefined,
  dock: AnchorDock | null,
) {
  useEffect(() => {
    const getVideo = (
      adapter as { getVideoElement?: () => HTMLVideoElement } | undefined
    )?.getVideoElement;
    if (!getVideo || (dock !== "left" && dock !== "right")) return;
    const video = getVideo.call(adapter);
    if (!video) return;
    const previous = {
      transform: video.style.transform,
      transition: video.style.transition,
    };
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    video.style.transition = reduceMotion
      ? previous.transition
      : "transform 320ms cubic-bezier(.2,.8,.2,1)";
    video.style.transform = SPLIT_TRANSFORM[dock];
    return () => {
      video.style.transform = previous.transform;
      // Keep the transition for the way back, then restore it.
      window.setTimeout(() => {
        video.style.transition = previous.transition;
      }, 340);
    };
  }, [adapter, dock]);
}

const FILL: React.CSSProperties = {
  position: "absolute",
  top: 0,
  left: 0,
  width: "100%",
  height: "100%",
  pointerEvents: "none",
};

/**
 * OverlayLayer - renders the docked anchor and completed tags over the
 * video. One anchor shows at a time (the controller keeps the newest).
 */
export const OverlayLayer: React.FC<OverlayLayerProps> = ({
  renderState,
  items,
  onAnchorClick,
  onAnchorDismiss,
  adapter,
  anchorStrings,
  openContentId,
  children,
}) => {
  // Build a map of items by content ID for easy lookup
  const itemMap = useMemo(() => {
    const map = new Map();
    for (const item of items) {
      map.set(item.content.getId(), item);
    }
    return map;
  }, [items]);

  // Anchors the viewer closed or opened, hidden here even when the host
  // does not wire onAnchorDismiss. Forgotten once they leave the render
  // state, so they can show again when playback reaches them afresh.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const visibleIds = useMemo(
    () => renderState.visibleAnchorIds ?? [],
    [renderState.visibleAnchorIds],
  );
  useEffect(() => {
    setHidden((prev) => {
      const next = new Set([...prev].filter((id) => visibleIds.includes(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [visibleIds]);

  // The anchor just closed or opened, sliding out: drawn until its exit
  // animation ends (never when the viewer prefers reduced motion).
  const [leaving, setLeaving] = useState<{
    id: string;
    title: string;
    dock: AnchorDock;
  } | null>(null);
  useEffect(() => {
    if (!leaving) return;
    // Fallback if animationend never fires (e.g. a hidden tab).
    const timer = window.setTimeout(() => setLeaving(null), EXIT_MS + 200);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  const dismiss = (contentId: string) => {
    const item = itemMap.get(contentId);
    if (item && motionAllowed()) {
      setLeaving({
        id: contentId,
        title: item.content.getTitle(),
        dock: item.hook.dock ?? "bottom",
      });
    }
    setHidden((prev) => new Set(prev).add(contentId));
    onAnchorDismiss?.(contentId);
  };

  // The newest visible anchor (the controller normally sends just one).
  const anchorItem = [...visibleIds]
    .reverse()
    .filter((id) => !hidden.has(id))
    .map((id) => itemMap.get(id))
    .find((item) => item && item.hook.type === "non-blocking");
  const anchorId: string | undefined = anchorItem?.content.getId();
  const anchorDock: AnchorDock | null = anchorItem
    ? (anchorItem.hook.dock ?? "bottom")
    : null;
  // Open content from a side dock keeps the split (one effect, so the
  // video does not grow back and shrink again when the anchor is opened).
  const openItem = openContentId ? itemMap.get(openContentId) : undefined;
  const openDock: AnchorDock | null =
    openItem?.hook.type === "non-blocking"
      ? (openItem.hook.dock ?? "bottom")
      : null;
  useSplitVideo(adapter, openDock ?? anchorDock);

  return (
    <div style={{ ...FILL, zIndex: 10 }}>
      {/* The layer is click-transparent so native video controls beneath
          it stay reachable; the anchor re-enables pointer events. */}
      <div style={FILL}>
        {anchorItem && anchorId && anchorDock && (
          <Anchor
            key={anchorId}
            id={anchorId}
            dock={anchorDock}
            title={anchorItem.content.getTitle()}
            strings={anchorStrings}
            isOpened={renderState.openedContentIds.includes(anchorId)}
            onClick={() => {
              dismiss(anchorId);
              anchorItem.content.open();
              onAnchorClick?.(anchorId);
            }}
            onClose={() => dismiss(anchorId)}
          />
        )}
        {leaving && leaving.id !== anchorId && (
          <Anchor
            key={`leaving-${leaving.id}`}
            id={leaving.id}
            dock={leaving.dock}
            title={leaving.title}
            strings={anchorStrings}
            leaving
            onExited={() => setLeaving(null)}
          />
        )}
      </div>

      <div style={FILL}>
        {renderState.completedTagIds?.map((contentId) => {
          const item = itemMap.get(contentId);
          if (!item) return null;
          return (
            <CompletedTag
              key={`completed-${contentId}`}
              id={contentId}
              title={item.content.getTitle()}
              placement={item.hook.placement}
            />
          );
        })}
      </div>

      {children}
    </div>
  );
};
