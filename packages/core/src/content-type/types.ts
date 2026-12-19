/**
 * Content type definitions and registry.
 */

export interface ContentTypePreloadDescriptor {
  /** URLs or resource identifiers to preload */
  urls?: string[];
  /** Optional timeout for preloading */
  timeoutMs?: number;
}

export interface PlaybackCallbacks {
  onComplete(score?: number): void;
  /**
   * The viewer may skip this content. Content with parts (e.g. a quiz's
   * questions) can then offer skipping a single part as well.
   */
  allowSkip?: boolean;
}

export interface ContentType<TData = unknown> {
  /** Unique identifier for this content type */
  getId(): string;

  /** Current version of this content type's data format */
  getVersion(): number;

  /**
   * Human-readable name shown to authors (e.g. "Quiz"). Editors fall back
   * to the id when omitted.
   */
  getDisplayName?(): string;

  /** One-line description shown next to the name when authors pick a type. */
  getDescription?(): string;

  /**
   * Name new interactions of this type start with, followed by their time
   * (e.g. "Spot Check" → "Spot Check 1:04"). Students see it. Editors fall
   * back to the display name.
   */
  getDefaultTitle?(): string;

  /**
   * Label for the player's Skip button for this data, e.g. "Skip quiz"
   * when the content also lets viewers skip a single question. Defaults
   * to "Skip".
   */
  getSkipLabel?(data: TData): string;

  /**
   * Checks authored data before it is saved. Returns author-facing
   * messages (e.g. "Question 1 needs text"); an empty array means the
   * content is ready. Editors block saving while any message remains.
   */
  validate?(data: TData): string[];

  /**
   * Determines the maximum score achievable.
   * If the content type is scorable and has a defined maximum score, it returns that value.
   * Otherwise, it returns undefined.
   */
  getMaximumScore(data: TData): number | undefined;

  /**
   * Optional hook describing assets to preload for this content.
   */
  preload?(): ContentTypePreloadDescriptor | Promise<void>;

  /**
   * Called by the editor to render this content type's own editing interface.
   * The content type is responsible for rendering into the provided container element.
   */
  renderEditor(
    container: HTMLElement,
    data: TData,
    onChange: (newData: TData) => void,
  ): void;

  /**
   * Called by the editor to rerender this content type's editing interface when the data changes.
   * The content type is responsible for updating the editor UI to reflect the new data, while keeping internal state intact.
   * If not implemented, the editor will be unmounted and remounted instead, which may cause loss of internal state.
   */
  updateEditor?(
    container: HTMLElement,
    data: TData,
    onChange: (newData: TData) => void,
  ): void;

  /**
   * Called by the editor when this content's editing session ends or switches to another content.
   * The content type must clean up any subscriptions, timers, or other resources.
   */
  unmount?(container: HTMLElement): void;

  /**
   * Called by the player to render this content type's playback interface.
   * The content type is responsible for rendering into the provided container element.
   * The content type must call callbacks.onComplete(score) when the user completes the content, passing the achieved score if applicable.
   * Tracking the score can be done with internal state.
   */
  renderPlayback(
    container: HTMLElement,
    data: TData,
    callbacks: PlaybackCallbacks,
  ): void;

  /**
   * Called by the player when this content's playback session ends or switches to another content.
   * The content type must clean up any subscriptions, timers, or other resources.
   */
  unmountPlayback?(container: HTMLElement): void;

  /**
   * Optional migration function to upgrade data from an older version.
   */
  migrate?(oldData: unknown, fromVersion: number): TData;
}

export class ContentTypeRegistry {
  private registry: Map<string, ContentType> = new Map();

  register(contentType: ContentType): void {
    if (this.registry.has(contentType.getId())) {
      throw new Error(
        `Content type with id "${contentType.getId()}" is already registered`,
      );
    }
    this.registry.set(contentType.getId(), contentType);
  }

  get(id: string): ContentType | undefined {
    return this.registry.get(id);
  }

  has(id: string): boolean {
    return this.registry.has(id);
  }

  getAll(): ContentType[] {
    return Array.from(this.registry.values());
  }
}
