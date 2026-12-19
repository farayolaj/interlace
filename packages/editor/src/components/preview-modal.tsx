import {
  ContentTypeRegistry,
  DEFAULT_STRINGS,
  type SerializedInteractiveMediaDocument,
  type Strings,
  type VideoAdapter,
} from "@interlacejs/core";
import { InteractiveVideoPlayer } from "@interlacejs/player";
import { NativeVideoAdapter } from "@interlacejs/native-adapter";
import { useCallback, useEffect, useRef, useState } from "react";
import { COLORS, FONTS, RADIUS, SPACE, TYPE } from "../tokens";
import { formatTime } from "../time-format";
import { type MediaAttacher, useAttachMedia } from "./use-attach-media";
import type { VideoAdapterFactory } from "./use-video-adapter";

/**
 * Localized strings consumed by `PreviewModal`. Extends the core
 * `Strings` so a host passing a single translation table covers every
 * editor surface. The fields below are the ones specific to the
 * preview modal; everything else (cancel, close, content error, …)
 * is inherited from `Strings`.
 */
export interface PreviewModalStrings extends Strings {
  /** Heading shown at the top of the modal. */
  title: string;
  /** Shown while the player is initializing. */
  loadingLabel: string;
  /** Shown next to the title when the preview starts part-way; `{time}` is replaced. */
  startsAtLabel: string;
  /** Restarts the preview from the beginning. */
  fromStartLabel: string;
}

/**
 * Defaults are derived from core's `DEFAULT_STRINGS` so a host that
 * overrides the core base gets matching inheritance automatically.
 */
export const DEFAULT_PREVIEW_MODAL_STRINGS: PreviewModalStrings = {
  ...DEFAULT_STRINGS,
  title: "Preview",
  loadingLabel: "Loading player…",
  startsAtLabel: "Starting at {time}",
  fromStartLabel: "Watch from start",
};

export interface PreviewModalProps {
  /** Whether the modal is open. The internal `<video>` only mounts when open, so audio stops on close. */
  isOpen: boolean;
  videoSrc: string;
  /** URL to play instead of `videoSrc` (playback only). */
  playbackSrc?: string;
  /**
   * Host media loader. When provided, the `<video>`'s `src` attribute is
   * not set; `attachMedia(video, playbackSrc ?? videoSrc)` runs when the
   * modal opens (before the adapter is created) and its cleanup runs on
   * close or source change. See `InterlaceEditorProps.attachMedia`.
   */
  attachMedia?: MediaAttacher;
  /**
   * Host adapter factory, used instead of `NativeVideoAdapter` (and of
   * `attachMedia`); the adapter loads `playbackSrc ?? videoSrc` itself.
   * See `InterlaceEditorProps.createVideoAdapter`.
   */
  createVideoAdapter?: VideoAdapterFactory;
  document: SerializedInteractiveMediaDocument;
  contentTypeRegistry: ContentTypeRegistry;
  onClose: () => void;
  strings?: Partial<PreviewModalStrings>;
  onError?: (error: Error) => void;
  /**
   * Seconds to start playback from when the modal opens (the editor passes
   * just before the playhead). The header then offers "Watch from start".
   */
  startAt?: number;
}

/**
 * PreviewModal - the "what students will see" surface for the editor.
 *
 * The modal mounts a fresh `<video>` element on open and wraps it in a
 * `NativeVideoAdapter`. The adapter is passed to the player's
 * `InteractiveVideoPlayer` for play / pause / seek control. The player's
 * overlay layer is positioned on top of the video via CSS — the
 * adapter's `mountOverlay` is not used (the player renders its own
 * overlay as a sibling of the video).
 *
 * The `<video>` and the adapter are created in a `useEffect` on `isOpen`,
 * and the adapter's `destroy()` is called on close. This guarantees the
 * modal's audio stops when the user closes it.
 *
 * `onError` and `onClose` are held in refs so a host-inlined callback
 * does not destroy and recreate the adapter (and thus the player's
 * controller) on every parent re-render while the modal is open.
 */
export function PreviewModal({
  isOpen,
  videoSrc,
  playbackSrc,
  attachMedia,
  createVideoAdapter,
  document,
  contentTypeRegistry,
  onClose,
  strings: stringsOverride,
  onError,
  startAt,
}: PreviewModalProps) {
  const strings = { ...DEFAULT_PREVIEW_MODAL_STRINGS, ...stringsOverride };
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  // Hold callbacks in refs so a host-inlined callback does not
  // destroy and recreate the adapter (and thus the player's
  // controller) on every parent re-render.
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  /** The adapter, tagged with the session whose <video> it wraps. */
  const [adapterState, setAdapterState] = useState<{
    adapter: VideoAdapter;
    sessionKey: number;
  } | null>(null);
  /**
   * Aspect ratio of the modal's video frame, derived from the
   * underlying video's intrinsic dimensions. `null` until metadata
   * loads; the container falls back to 16:9 in that case. Using the
   * intrinsic ratio prevents distortion of non-16:9 sources (4:3,
   * portrait, etc.) and keeps the player's anchor alignment honest
   * (the % placement system maps to the container box, which is
   * only the video frame when the container hugs the video's
   * aspect).
   */
  const [aspectRatio, setAspectRatio] = useState<number | null>(null);
  const srcToPlay = playbackSrc ?? videoSrc;
  /**
   * Each "Watch from start" begins a new session: the video and player
   * remount so every interaction starts fresh.
   */
  const [session, setSession] = useState({ key: 0, fromStart: false });
  useEffect(() => {
    if (!isOpen) setSession({ key: 0, fromStart: false });
  }, [isOpen]);
  const effectiveStartAt = session.fromStart ? 0 : (startAt ?? 0);

  // Declared before the adapter effect so the source is attached first
  // in the same commit; detaches when the <video> unmounts on close.
  useAttachMedia(
    videoRef,
    srcToPlay,
    createVideoAdapter ? undefined : attachMedia,
    onError,
  );
  // Read from a ref: a host-inlined factory must not re-create the adapter
  // (and the player's controller) on every render.
  const createAdapterRef = useRef(createVideoAdapter);
  createAdapterRef.current = createVideoAdapter;

  // Construct the adapter after the <video> mounts; destroy on close.
  useEffect(() => {
    if (!isOpen) {
      setAdapterState(null);
      return;
    }
    const video = videoRef.current;
    if (!video) {
      // Unreachable: the <video> renders iff isOpen, and React commits
      // refs before running passive effects. The check satisfies
      // TypeScript's non-null requirement on the ref.
      return;
    }
    let native: (VideoAdapter & { destroy(): void }) | null = null;
    try {
      const create = createAdapterRef.current;
      native = create
        ? create(video, srcToPlay)
        : new NativeVideoAdapter(video);
      setAdapterState({ adapter: native, sessionKey: session.key });
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      onErrorRef.current?.(error);
      setAdapterState(null);
      return;
    }
    return () => {
      try {
        native?.destroy();
      } catch {
        // destroy() can throw if the wrapper was already detached;
        // ignore — the DOM is going away anyway.
      }
      setAdapterState(null);
    };
  }, [isOpen, srcToPlay, session.key]);

  // Focus management: move focus to the close button on open, restore
  // the previously-focused element on close. The player's own
  // BlockingOverlay traps focus once it appears; this just sets the
  // initial focus when the modal opens.
  useEffect(() => {
    if (!isOpen) return;
    previouslyFocusedRef.current =
      (globalThis.document?.activeElement as HTMLElement | null) ?? null;
    closeButtonRef.current?.focus();
    return () => {
      const prev = previouslyFocusedRef.current;
      if (prev && typeof prev.focus === "function") {
        prev.focus();
      }
    };
  }, [isOpen]);

  // Close on Escape, like a native modal.
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen]);

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // Only close when the user clicks the backdrop, not the modal
      // content.
      if (e.target === e.currentTarget) onCloseRef.current();
    },
    [],
  );

  const handleLoadedMetadata = useCallback(
    (e: React.SyntheticEvent<HTMLVideoElement>) => {
      const v = e.currentTarget;
      if (v.videoWidth > 0 && v.videoHeight > 0) {
        setAspectRatio(v.videoWidth / v.videoHeight);
      }
    },
    [],
  );

  if (!isOpen) return null;

  const containerAspectRatio = aspectRatio ?? 16 / 9;
  const adapter =
    adapterState?.sessionKey === session.key ? adapterState.adapter : null;

  return (
    <div
      className="preview-modal-backdrop"
      data-testid="preview-modal-backdrop"
      role="presentation"
      onClick={handleBackdropClick}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(0, 0, 0, 0.7)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        className="preview-modal"
        data-testid="preview-modal"
        role="dialog"
        aria-modal="true"
        aria-label={strings.title}
        onClick={handleBackdropClick}
        style={{
          position: "relative",
          backgroundColor: COLORS.black,
          borderRadius: RADIUS.lg,
          padding: SPACE[4],
          maxWidth: "90vw",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          gap: SPACE[2],
          boxShadow: "0 16px 48px rgba(0, 0, 0, 0.35)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            color: COLORS.white,
          }}
        >
          <h3
            style={{
              margin: 0,
              fontFamily: FONTS.display,
              fontSize: TYPE.md,
              fontWeight: 700,
              color: COLORS.white,
            }}
          >
            {strings.title}
            {effectiveStartAt > 0 ? (
              <span
                data-testid="preview-modal-starts-at"
                style={{
                  marginLeft: SPACE[2],
                  fontWeight: 400,
                  fontSize: TYPE.sm,
                  color: "rgba(255, 255, 255, 0.75)",
                }}
              >
                {strings.startsAtLabel.replace(
                  "{time}",
                  formatTime(effectiveStartAt),
                )}
              </span>
            ) : null}
          </h3>
          <div style={{ display: "flex", gap: SPACE[2] }}>
            {startAt !== undefined && startAt > 0 ? (
              <button
                type="button"
                onClick={() =>
                  setSession((prev) => ({ key: prev.key + 1, fromStart: true }))
                }
                data-testid="preview-modal-from-start"
                className="interlace-btn"
                style={{
                  backgroundColor: "transparent",
                  border: "1px solid rgba(255, 255, 255, 0.4)",
                  color: COLORS.white,
                }}
              >
                {strings.fromStartLabel}
              </button>
            ) : null}
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              data-testid="preview-modal-close"
              aria-label={strings.closeLabel}
              className="interlace-btn"
              style={{
                backgroundColor: "transparent",
                border: "1px solid rgba(255, 255, 255, 0.4)",
                color: COLORS.white,
              }}
            >
              {strings.closeLabel}
            </button>
          </div>
        </div>
        <div
          className="preview-modal-content"
          data-testid="preview-modal-content"
          style={{
            position: "relative",
            width: "min(80vw, 960px)",
            aspectRatio: String(containerAspectRatio),
            backgroundColor: "#000",
          }}
        >
          <div
            key={session.key}
            className="preview-modal-video-container"
            data-testid="preview-modal-video-container"
            style={{ width: "100%", height: "100%" }}
          >
            <video
              ref={videoRef}
              src={attachMedia || createVideoAdapter ? undefined : srcToPlay}
              controls
              preload="metadata"
              onLoadedMetadata={handleLoadedMetadata}
              data-testid="preview-modal-video"
              style={{
                width: "100%",
                height: "100%",
                display: "block",
              }}
            />
          </div>
          {adapter ? (
            <div
              className="preview-modal-player-container"
              data-testid="preview-modal-player-container"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
                pointerEvents: "none",
              }}
            >
              <InteractiveVideoPlayer
                key={session.key}
                startAt={effectiveStartAt > 0 ? effectiveStartAt : undefined}
                adapter={adapter}
                document={document}
                registry={contentTypeRegistry}
                onError={onErrorRef.current}
              />
            </div>
          ) : (
            <div
              data-testid="preview-modal-loading"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: COLORS.textMuted,
                fontSize: TYPE.sm,
              }}
            >
              {strings.loadingLabel}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
