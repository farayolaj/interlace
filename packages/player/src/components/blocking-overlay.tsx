import {
  type AnchorDock,
  ContentInstance,
  ContentType,
  ensureInterlaceStyles,
  Hook,
} from "@interlacejs/core";
import React, { useEffect, useRef, useState } from "react";
import { EXIT_MS, motionAllowed } from "../motion";
import { COLORS, FONTS, RADIUS, SPACE, TYPE } from "../tokens";

export interface BlockingOverlayProps {
  content: ContentInstance;
  /**
   * The content type owning `content` — its `renderPlayback` mounts
   * into the overlay body and its `unmountPlayback` tears it down on
   * close/unmount.
   */
  contentType: ContentType;
  /**
   * Skip affordance for NON-blocking content opened in the overlay: the
   * user declines this hook for the current window visit. The parent
   * wires this to `skipContent` (controller-managed skip memory) and
   * clears the selection. Blocking content shows Skip only when its hook
   * sets `allowSkip`.
   */
  onSkip?: () => void;
  /**
   * Called with the reported score when the content's playback
   * completes itself via `callbacks.onComplete` (the parent then
   * completes the item through the controller).
   */
  onContentComplete?: (score?: number) => void;
  /**
   * Completing mode: the content body is swapped for a completion
   * surface (animated check + "Completed" + score) that persists until
   * the user acknowledges it.
   */
  completing?: boolean;
  /** Score reported by the completed content, shown in completing mode. */
  completingScore?: number;
  /**
   * Completion-acknowledgement control (programmatic owner: the player).
   * The completing surface's ONLY exit is the Continue button that calls
   * this — it is not a dismiss affordance; the parent resumes playback and
   * unmounts the overlay.
   */
  onContinue?: () => void;
  /**
   * Shows Skip even for blocking content whose hook does not set
   * `allowSkip`, e.g. content the viewer completed in an earlier session.
   */
  allowSkip?: boolean;
  /**
   * Content opened from a docked anchor shows where the anchor was, inside
   * the player (the nearest positioned ancestor) instead of over the page:
   * `left`/`right` fill that half beside the shrunk video, `bottom` is a
   * card over the video. Without it the overlay covers the page (blocking
   * content). In a narrow player a side panel takes the full width.
   */
  dock?: AnchorDock;
  /**
   * Seconds the completion surface waits before continuing by itself
   * (the Continue button counts down). 0 turns it off. Default 5.
   */
  autoContinueSeconds?: number;
}

/** Below this player width a side panel would be too narrow to read. */
const NARROW_PLAYER_PX = 560;

/** Non-blocking content can always be skipped; blocking only with allowSkip. */
function canSkip(hook: Hook): boolean {
  return hook.type === "non-blocking" || hook.allowSkip === true;
}

/**
 * BlockingOverlay - modal overlay for blocking content.
 * Implements focus trap to keep focus within the overlay.
 * Pauses video while open.
 *
 * Playback mounting (container-identity contract): the content type's
 * `renderPlayback`/`unmountPlayback` receive the same body container
 * element for the overlay's lifetime; React holds the ref stable while
 * the overlay is open.
 */
export const BlockingOverlay: React.FC<BlockingOverlayProps> = ({
  content,
  contentType,
  onContentComplete,
  onSkip,
  completing = false,
  completingScore,
  onContinue,
  allowSkip = false,
  dock,
  autoContinueSeconds = 5,
}) => {
  // The side panel's slide-in lives in the shared stylesheet.
  useEffect(() => ensureInterlaceStyles(), []);
  const overlayRef = useRef<HTMLDivElement>(null);
  // Leaving (Skip or Continue): the exit animation plays, then the parent
  // is told, which unmounts the overlay and resumes the video.
  const [closing, setClosing] = useState(false);
  const exitTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(exitTimer.current), []);
  const leave = (then: () => void) => {
    if (closing) return;
    if (!motionAllowed()) {
      then();
      return;
    }
    setClosing(true);
    exitTimer.current = window.setTimeout(then, EXIT_MS);
  };

  // Whether the player is too narrow for a side panel.
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = overlayRef.current;
    if (!dock || !el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setNarrow(entry.contentRect.width < NARROW_PLAYER_PX);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [dock]);
  const bodyRef = useRef<HTMLDivElement>(null);
  // Drives the completion surface's fade/slide-in transition.
  const [revealed, setRevealed] = useState(false);

  // Mount/unmount the content type's playback session. The same body
  // completion callback is ref-stabilized so identity churn cannot
  // tear the session down.
  const onContentCompleteRef = useRef(onContentComplete);
  onContentCompleteRef.current = onContentComplete;
  const showSkip = allowSkip || canSkip(content.getHook());
  // Read once at mount: changing it must not restart the content.
  const showSkipRef = useRef(showSkip);
  showSkipRef.current = showSkip;
  const skipLabel = contentType?.getSkipLabel?.(content.getData()) ?? "Skip";

  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !contentType) return;

    try {
      contentType.renderPlayback(body, content.getData(), {
        onComplete: (score) => {
          onContentCompleteRef.current?.(score);
        },
        allowSkip: showSkipRef.current,
      });
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      // Render failures surface through the overlay's own body rather
      // than crashing the player: show the error in place.
      body.textContent = error.message;
      return;
    }

    return () => {
      contentType.unmountPlayback?.(body);
    };
  }, [contentType, content]);

  // When the overlay enters completing mode, flip `revealed` on the next
  // frame so the CSS transitions animate the check + label in.
  useEffect(() => {
    if (!completing) {
      setRevealed(false);
      return;
    }
    const raf = requestAnimationFrame(() => setRevealed(true));
    return () => cancelAnimationFrame(raf);
  }, [completing]);

  // Focus trap: keep focus within overlay. Re-runs when completing mode
  // flips so the completion surface's Continue button joins the trap and
  // receives focus as the surface appears (the content body's focusables
  // are gone by then).
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;

    const focusableElements = overlay.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );

    if (focusableElements.length === 0) return;

    const firstElement = focusableElements[0] as HTMLElement;
    const lastElement = focusableElements[
      focusableElements.length - 1
    ] as HTMLElement;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;

      if (e.shiftKey) {
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement.focus();
        }
      } else {
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    };

    overlay.addEventListener("keydown", handleKeyDown);
    firstElement.focus();

    return () => {
      overlay.removeEventListener("keydown", handleKeyDown);
    };
  }, [completing]);

  // Auto-continue: once completed, Continue counts down and fires itself.
  const [remaining, setRemaining] = useState(autoContinueSeconds);
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    if (!completing || autoContinueSeconds <= 0) return;
    setRemaining(autoContinueSeconds);
    let left = autoContinueSeconds;
    const timer = window.setInterval(() => {
      left -= 1;
      setRemaining(left);
      if (left <= 0) {
        window.clearInterval(timer);
        leaveRef.current(() => onContinueRef.current?.());
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [completing, autoContinueSeconds]);
  const counting = completing && autoContinueSeconds > 0;

  const completionSurface = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: `${SPACE[3]}px`,
        padding: `${SPACE[4]}px 0`,
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: "50%",
          backgroundColor: COLORS.accentLighter,
          color: COLORS.accent,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: TYPE.xl,
          fontWeight: 600,
          lineHeight: 1,
          opacity: revealed ? 1 : 0,
          transform: revealed ? "scale(1)" : "scale(0.6)",
          transition: "opacity 200ms ease, transform 200ms ease",
        }}
        aria-hidden="true"
      >
        ✓
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: `${SPACE[1]}px`,
          margin: 0,
          fontFamily: FONTS.display,
          fontSize: TYPE.lg,
          fontWeight: 600,
          color: COLORS.text,
          opacity: revealed ? 1 : 0,
          transform: revealed ? "none" : "translateY(6px)",
          transition: "opacity 250ms ease 120ms, transform 250ms ease 120ms",
        }}
      >
        <span>Completed</span>
        {typeof completingScore === "number" && (
          <span
            aria-label={`completion-score-${completingScore}`}
            style={{
              display: "inline-block",
              padding: `0 ${SPACE[2]}px`,
              borderRadius: `${RADIUS.sm}`,
              backgroundColor: COLORS.accent,
              color: COLORS.accentContrast,
              fontSize: TYPE.sm,
              fontWeight: 600,
              verticalAlign: "middle",
            }}
          >
            Score: {completingScore}/{content.getMaximumScore()}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => leave(() => onContinue?.())}
        data-testid="blocking-overlay-continue"
        aria-label="Continue"
        style={{
          position: "relative",
          overflow: "hidden",
          marginTop: `${SPACE[3]}px`,
          padding: `${SPACE[2]}px ${SPACE[5]}px`,
          backgroundColor: COLORS.accent,
          color: COLORS.accentContrast,
          border: "none",
          borderRadius: `${RADIUS.sm}`,
          cursor: "pointer",
          fontSize: TYPE.md,
          fontWeight: 600,
          transition: "background-color 150ms ease",
          opacity: revealed ? 1 : 0,
        }}
      >
        {counting && (
          // Drains over the countdown (still under reduced motion: the
          // number keeps counting).
          <span
            aria-hidden="true"
            className="interlace-countdown"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: 3,
              backgroundColor: "rgba(255,255,255,0.55)",
              transformOrigin: "left",
              animationDuration: `${autoContinueSeconds}s`,
            }}
          />
        )}
        Continue
        {counting && (
          <span
            data-testid="blocking-overlay-countdown"
            aria-hidden="true"
            style={{
              marginLeft: SPACE[1],
              fontVariantNumeric: "tabular-nums",
              opacity: 0.85,
            }}
          >
            ({Math.max(remaining, 0)})
          </span>
        )}
      </button>
      {counting && (
        <span
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            overflow: "hidden",
            clip: "rect(0 0 0 0)",
          }}
        >
          Continuing automatically in {autoContinueSeconds} seconds
        </span>
      )}
    </div>
  );

  const side = dock === "left" || dock === "right" ? dock : null;
  const asPanel = side !== null && !narrow;

  const outerStyle: React.CSSProperties = dock
    ? {
        // Inside the player: its nearest positioned ancestor.
        position: "absolute",
        inset: 0,
        zIndex: 20,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        // A side panel leaves the paused video in view; a card dims it.
        backgroundColor: asPanel ? "transparent" : "rgba(0, 0, 0, 0.6)",
        pointerEvents: asPanel ? "none" : "auto",
      }
    : {
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.7)",
        zIndex: 1000,
        // Re-enable pointer events explicitly: the editor's preview
        // modal mounts the player inside a `pointerEvents: "none"`
        // container, and a descendant with `auto` re-enables it.
        pointerEvents: "auto",
      };

  const cardStyle: React.CSSProperties = asPanel
    ? {
        position: "absolute",
        top: 0,
        bottom: 0,
        [side]: 0,
        width: "50%",
        boxSizing: "border-box",
        backgroundColor: COLORS.surface,
        padding: `${SPACE[4]}px`,
        overflowY: "auto",
        pointerEvents: "auto",
        boxShadow: "0 0 32px rgba(0, 0, 0, 0.35)",
      }
    : {
        backgroundColor: COLORS.surface,
        borderRadius: `${RADIUS.lg}`,
        padding: `${dock ? SPACE[4] : SPACE[5]}px`,
        maxWidth: "500px",
        width: dock ? "calc(100% - 32px)" : "90%",
        boxSizing: "border-box",
        // Inside the player the card fits the frame and scrolls.
        maxHeight: dock ? "calc(100% - 32px)" : "80vh",
        overflowY: "auto",
        boxShadow: "0 16px 48px rgba(0, 0, 0, 0.35)",
      };

  return (
    <div
      ref={overlayRef}
      data-testid="blocking-overlay"
      data-dock={dock}
      data-closing={closing || undefined}
      // In the player the dim fades in with the card; both fade out.
      className={
        closing
          ? "interlace-fade-out"
          : dock && !asPanel
            ? "interlace-fade-in"
            : undefined
      }
      style={closing ? { ...outerStyle, pointerEvents: "none" } : outerStyle}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`blocking-content-${content.getId()}`}
    >
      <div
        data-testid="blocking-overlay-card"
        className={
          asPanel
            ? `interlace-dock interlace-dock--${side}${
                closing ? ` interlace-dock-out--${side}` : ""
              }`
            : closing
              ? "interlace-card-out"
              : dock
                ? "interlace-card-in"
                : undefined
        }
        style={cardStyle}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: `${SPACE[2]}px`,
          }}
        >
          <h2
            id={`blocking-content-${content.getId()}`}
            style={{
              marginTop: 0,
              fontFamily: FONTS.display,
              fontSize: TYPE.lg,
              fontWeight: 600,
              color: COLORS.text,
            }}
          >
            {content.getTitle()}
          </h2>
          {showSkip && (
            <button
              type="button"
              data-testid="blocking-overlay-skip"
              onClick={() =>
                leave(() => {
                  content.skip();
                  onSkip?.();
                })
              }
              // Once completed, Continue is the only way on: Skip fades out.
              disabled={completing}
              aria-hidden={completing || undefined}
              tabIndex={completing ? -1 : undefined}
              style={{
                // A quiet way out, not a warning.
                flex: "none",
                padding: `${SPACE[1]}px ${SPACE[3]}px`,
                backgroundColor: "transparent",
                color: COLORS.text,
                border: `1px solid ${COLORS.borderStrong}`,
                borderRadius: `${RADIUS.sm}`,
                cursor: "pointer",
                fontSize: TYPE.sm,
                fontWeight: 600,
                opacity: completing ? 0 : 1,
                visibility: completing ? "hidden" : "visible",
                transition: completing
                  ? "opacity 200ms ease, visibility 0s linear 200ms"
                  : "background-color 150ms ease, opacity 200ms ease",
              }}
            >
              {skipLabel}
            </button>
          )}
        </div>

        {completing ? (
          completionSurface
        ) : (
          <div style={{ margin: `${SPACE[4]}px 0` }}>
            <div ref={bodyRef} />
          </div>
        )}
      </div>
    </div>
  );
};
