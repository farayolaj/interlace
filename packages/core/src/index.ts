// Events
export { EventEmitter } from "./events/event-emitter";
export type { EventListener } from "./events/event-emitter";

// Strings
export { DEFAULT_STRINGS } from "./strings/default-strings";
export type { Strings } from "./strings/default-strings";

// Error codes
export { ContentErrorCode, ErrorCode } from "./errors/codes";

// Hooks
export {
  ANCHOR_DOCKS,
  isBlockingHook,
  isNonBlockingHook,
} from "./hook/types";
export type {
  AnchorDock,
  BlockingHook,
  Hook,
  NonBlockingHook,
  Placement,
} from "./hook/types";
export { validateHookOverlaps } from "./hook/validation";
export {
  ANCHOR_DEFAULT_SIZE,
  ANCHOR_MAX_LINES,
  ANCHOR_SHADOW,
  ANCHOR_WIDTH,
  anchorBoxStyle,
  anchorLookStyle,
} from "./hook/anchor-size";
export type {
  HookOverlapViolation,
  HookValidationOptions,
} from "./hook/validation";

// Theme
export {
  COLORS,
  CONTROL_HEIGHT,
  FOCUS_RING,
  FONTS,
  RADIUS,
  SHADOWS,
  SPACE,
  TYPE,
} from "./theme/tokens";
export {
  ensureInterlaceStyles,
  INTERLACE_STYLESHEET,
  themeToCssVariables,
} from "./theme/theme";
export type { InterlaceTheme } from "./theme/theme";

// Content types
export { ContentTypeRegistry } from "./content-type/types";
export type {
  ContentType,
  ContentTypePreloadDescriptor,
} from "./content-type/types";

// Content
export { ContentInstance } from "./content/content-instance";
export type { ContentInstanceEvents } from "./content/content-instance";
export type { ContentRecord, ContentState } from "./content/types";

// Video adapter
export {
  ProgrammaticActionGuard,
  supportsQuality,
} from "./video-adapter/types";
export type {
  QualityCapableAdapter,
  QualityLevel,
  VideoAdapter,
  VideoAdapterEvent,
  VideoAdapterEventType,
} from "./video-adapter/types";

// Interactive media controller
export { InteractiveMediaController } from "./interactive-media/controller";
export type {
  InteractiveMediaControllerEvents,
  InteractiveMediaControllerOptions,
  RenderState,
} from "./interactive-media/controller";

// Serialization
export { deserialize } from "./serialization/deserialize";
export type {
  SerializedContent,
  SerializedHook,
  SerializedInteractiveMediaDocument,
  SerializedInteractiveMediaItem,
} from "./serialization/schema";
export { serialize } from "./serialization/serialize";
export { validateDocument } from "./serialization/validate";
export type { ValidationError } from "./serialization/validate";
