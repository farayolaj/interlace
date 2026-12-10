import { COLORS } from "../theme/tokens";
import type { Placement } from "./types";

/**
 * Anchors have a fixed size: only their position is authored. The width
 * scales with the video between a minimum and a maximum, and the height
 * grows with the title (up to {@link ANCHOR_MAX_LINES} lines, then the
 * title is truncated and shown in full on hover). The stored
 * `placement.width`/`height` are ignored.
 */
export const ANCHOR_WIDTH = "clamp(120px, 22%, 240px)";

/** Lines of title shown on an anchor before it is truncated. */
export const ANCHOR_MAX_LINES = 3;

/** Placement size written for new and re-saved hooks (unused for display). */
export const ANCHOR_DEFAULT_SIZE = { width: 20, height: 20 } as const;

/**
 * Absolute-position style for an anchor at `placement`, kept inside the
 * video horizontally (x is the anchor's left edge, y its top edge, both %).
 */
export function anchorBoxStyle(placement: Pick<Placement, "x" | "y">): {
  left: string;
  top: string;
  width: string;
} {
  return {
    left: `clamp(0px, ${placement.x}%, calc(100% - ${ANCHOR_WIDTH}))`,
    top: `${placement.y}%`,
    width: ANCHOR_WIDTH,
  };
}

/**
 * Shadow that keeps an anchor visible on any video frame: a thin dark ring
 * outside the white border (shows on light frames) plus a soft drop shadow.
 */
export const ANCHOR_SHADOW =
  "0 0 0 1px rgba(0, 0, 0, 0.45), 0 4px 14px rgba(0, 0, 0, 0.45)";

/**
 * The anchor's look, shared by the player and the editor's placement box:
 * a solid accent fill with a white border and a dark ring. Opened anchors
 * invert to a white fill with accent text so the state stays readable.
 */
export function anchorLookStyle(options: { opened?: boolean } = {}): {
  backgroundColor: string;
  color: string;
  border: string;
  boxShadow: string;
} {
  return options.opened
    ? {
        backgroundColor: COLORS.surface,
        color: COLORS.accent,
        border: `2px solid ${COLORS.accent}`,
        boxShadow: ANCHOR_SHADOW,
      }
    : {
        backgroundColor: COLORS.accent,
        color: COLORS.accentContrast,
        border: "2px solid #ffffff",
        boxShadow: ANCHOR_SHADOW,
      };
}
