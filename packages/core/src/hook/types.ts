/**
 * Hook types defining when and where interactive content appears.
 */

export interface Placement {
  /** Percentage from left (0-100) */
  x: number;
  /** Percentage from top (0-100) */
  y: number;
  /** Width as percentage of video (0-100) */
  width: number;
  /** Height as percentage of video (0-100) */
  height: number;
}

export interface BlockingHook {
  type: "blocking";
  /** Timestamp in seconds when content should trigger */
  timestamp: number;
  /** Where to place the content on the video surface */
  placement: Placement;
  /**
   * Whether the viewer may skip the content and keep watching. Defaults to
   * false: the video stays paused until the content is completed.
   */
  allowSkip?: boolean;
}

export interface NonBlockingHook {
  type: "non-blocking";
  /** Start time in seconds */
  start: number;
  /** End time in seconds */
  end: number;
  /** Where to place the anchor on the video surface */
  placement: Placement;
  /** Whether content shows immediately or an anchor is shown first */
  revealBehavior: "immediate" | "click";
  /**
   * Where the anchor docks on the video: a full-width bar along the
   * bottom (the default), or a panel taking the left or right half.
   * Docked anchors ignore `placement` and `end`: they appear at `start`
   * and stay until the viewer closes or opens them.
   */
  dock?: AnchorDock;
}

/** Where a non-blocking hook's anchor docks on the video. */
export type AnchorDock = "bottom" | "left" | "right";

export const ANCHOR_DOCKS: readonly AnchorDock[] = ["bottom", "left", "right"];

export type Hook = BlockingHook | NonBlockingHook;

export function isBlockingHook(hook: Hook): hook is BlockingHook {
  return hook.type === "blocking";
}

export function isNonBlockingHook(hook: Hook): hook is NonBlockingHook {
  return hook.type === "non-blocking";
}
