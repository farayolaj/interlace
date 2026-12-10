import {
  anchorBoxStyle,
  anchorLookStyle,
  ensureInterlaceStyles,
} from "@interlacejs/core";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RADIUS, SPACE, TYPE } from "../tokens";

export interface AnchorProps {
  id: string;
  /** Only `x`/`y` are used: anchors have a fixed size (see `ANCHOR_WIDTH`). */
  placement: { x: number; y: number; width: number; height: number };
  title: string;
  isOpened?: boolean;
  onClick?: () => void;
}

/**
 * Whether the element's text is cut off by its line clamp. Used to show
 * the full title on hover only when part of it is hidden.
 */
export function useIsTruncated<T extends HTMLElement>(text: string) {
  const ref = useRef<T>(null);
  const [truncated, setTruncated] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setTruncated(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);
  return [ref, truncated] as const;
}

/**
 * Anchor component - a clickable button for non-blocking content.
 * Fixed width (scales with the video between a min and a max), height
 * grows with the title up to three lines; longer titles are truncated and
 * shown in full in a label on hover/focus. Minimum 44px touch target.
 */
export const Anchor = React.forwardRef<HTMLButtonElement, AnchorProps>(
  ({ id, placement, title, isOpened, onClick }, ref) => {
    const [textRef, truncated] = useIsTruncated<HTMLSpanElement>(title);
    // Hosts may compose their own player from these parts, so the anchor
    // brings the shared styles it relies on (title clamp, tip, pulse).
    useEffect(() => ensureInterlaceStyles(), []);

    return (
      <button
        ref={ref}
        type="button"
        // Pulses twice when it appears (skipped under reduced motion).
        className="interlace-anchor interlace-anchor--pulse"
        onClick={onClick}
        aria-label={title}
        data-content-id={id}
        style={{
          position: "absolute",
          ...anchorBoxStyle(placement),
          boxSizing: "border-box",
          minHeight: 44,
          padding: `${SPACE[2]}px ${SPACE[3]}px`,
          fontSize: TYPE.md,
          fontWeight: 600,
          lineHeight: 1.3,
          // Accent fill, white border, dark ring: visible on any frame.
          ...anchorLookStyle({ opened: isOpened }),
          borderRadius: `${RADIUS.sm}`,
          cursor: "pointer",
          transition:
            "background-color 150ms ease, color 150ms ease, box-shadow 150ms ease",
          zIndex: 2,
          // The anchors layer is pointer-transparent; each anchor
          // re-enables pointer events for itself.
          pointerEvents: "auto",
        }}
      >
        <span ref={textRef} className="interlace-anchor-text">
          {title}
        </span>
        {truncated ? (
          <span
            aria-hidden="true"
            data-testid="anchor-full-title"
            className={
              placement.y < 15
                ? "interlace-anchor-tip interlace-anchor-tip--below"
                : "interlace-anchor-tip"
            }
          >
            {title}
          </span>
        ) : null}
      </button>
    );
  },
);

Anchor.displayName = "Anchor";
