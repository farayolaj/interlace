import {
  ANCHOR_SHADOW,
  type AnchorDock,
  ensureInterlaceStyles,
} from "@interlacejs/core";
import React, { useEffect } from "react";
import { COLORS, FONTS, SPACE, TYPE } from "../tokens";

/** UI strings of the docked anchor (English defaults). */
export interface AnchorStrings {
  /** Call to action on the anchor. */
  openLabel: string;
  /** Accessible label of the close button (followed by the title). */
  closeLabel: string;
}

export const DEFAULT_ANCHOR_STRINGS: AnchorStrings = {
  openLabel: "Open",
  closeLabel: "Close",
};

/**
 * Space kept clear under a bottom-docked anchor for the video's own
 * controls. Hosts can override it with `--interlace-dock-bottom-offset`.
 */
export const DOCK_BOTTOM_OFFSET = "var(--interlace-dock-bottom-offset, 52px)";

export interface AnchorProps {
  id: string;
  title: string;
  /** Where the anchor docks; defaults to a full-width bar at the bottom. */
  dock?: AnchorDock;
  /** @deprecated Docked anchors ignore the authored placement. */
  placement?: { x: number; y: number; width: number; height: number };
  isOpened?: boolean;
  /** Opens the content (the whole anchor is clickable). */
  onClick?: () => void;
  /** Closes the anchor without opening it. */
  onClose?: () => void;
  strings?: Partial<AnchorStrings>;
  /**
   * The anchor was just closed or opened: it slides back out to its edge,
   * ignores input, then calls `onExited`.
   */
  leaving?: boolean;
  onExited?: () => void;
}

const CHEVRON = (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M9 6l6 6-6 6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CROSS = (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M6 6l12 12M18 6L6 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Anchor for non-blocking content, docked to the video: a full-width bar
 * along the bottom (above the video's controls), or a panel filling the
 * left or right half. It slides in and stays until the viewer opens it (a
 * click anywhere on it) or closes it (the × at its top-right corner).
 */
export const Anchor = React.forwardRef<HTMLButtonElement, AnchorProps>(
  (
    {
      id,
      title,
      dock = "bottom",
      isOpened,
      onClick,
      onClose,
      strings,
      leaving = false,
      onExited,
    },
    ref,
  ) => {
    // Hosts may compose their own player from these parts, so the anchor
    // brings the shared styles it relies on (clamp, slide-in).
    useEffect(() => ensureInterlaceStyles(), []);
    const s = { ...DEFAULT_ANCHOR_STRINGS, ...strings };
    const side = dock !== "bottom";

    const frame: React.CSSProperties = side
      ? { top: 0, bottom: 0, width: "50%", [dock]: 0 }
      : { left: 0, right: 0, bottom: DOCK_BOTTOM_OFFSET };

    return (
      <div
        className={`interlace-dock interlace-dock--${dock}${
          leaving
            ? ` interlace-dock-out--${dock}`
            : // Slides in, then pulses twice to draw the eye.
              " interlace-anchor--pulse"
        }`}
        data-content-id={id}
        data-dock={dock}
        data-testid={leaving ? "interlace-anchor-leaving" : "interlace-anchor"}
        aria-hidden={leaving || undefined}
        onAnimationEnd={(event) => {
          // Its own slide-out (not one bubbling up from inside).
          if (leaving && event.target === event.currentTarget) onExited?.();
        }}
        style={{
          position: "absolute",
          ...frame,
          boxSizing: "border-box",
          display: "flex",
          backgroundColor: COLORS.accent,
          color: COLORS.accentContrast,
          boxShadow: ANCHOR_SHADOW,
          fontFamily: FONTS.body,
          zIndex: 2,
          // The anchors layer is pointer-transparent; the anchor
          // re-enables pointer events for itself.
          pointerEvents: leaving ? "none" : "auto",
          opacity: isOpened ? 0.85 : 1,
        }}
      >
        <button
          ref={ref}
          type="button"
          className="interlace-anchor interlace-dock-open"
          onClick={onClick}
          aria-label={`${title} — ${s.openLabel}`}
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: side ? "column" : "row",
            alignItems: "center",
            justifyContent: side ? "center" : "space-between",
            gap: side ? SPACE[4] : SPACE[3],
            minHeight: 48,
            margin: 0,
            padding: side
              ? `${SPACE[6]}px ${SPACE[5]}px`
              : `${SPACE[3]}px 44px ${SPACE[3]}px ${SPACE[4]}px`,
            border: "none",
            background: "transparent",
            color: "inherit",
            font: "inherit",
            textAlign: side ? "center" : "left",
            cursor: "pointer",
          }}
        >
          <span
            className="interlace-dock-title"
            title={title}
            style={{
              minWidth: 0,
              fontFamily: FONTS.display,
              fontSize: side ? TYPE.xl : TYPE.md,
              fontWeight: 600,
              lineHeight: 1.3,
            }}
          >
            {title}
          </span>
          <span
            aria-hidden="true"
            style={{
              flexShrink: 0,
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: `${SPACE[1]}px ${SPACE[3]}px`,
              borderRadius: 999,
              backgroundColor: COLORS.white,
              color: COLORS.accent,
              fontSize: TYPE.sm,
              fontWeight: 600,
            }}
          >
            {s.openLabel}
            {CHEVRON}
          </span>
        </button>
        <button
          type="button"
          className="interlace-dock-close"
          onClick={onClose}
          aria-label={`${s.closeLabel} ${title}`}
          data-testid="interlace-anchor-close"
          style={{
            position: "absolute",
            top: SPACE[1],
            right: SPACE[1],
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 28,
            height: 28,
            padding: 0,
            border: "none",
            borderRadius: 999,
            background: "rgba(0,0,0,.2)",
            color: "inherit",
            cursor: "pointer",
          }}
        >
          {CROSS}
        </button>
      </div>
    );
  },
);

Anchor.displayName = "Anchor";
