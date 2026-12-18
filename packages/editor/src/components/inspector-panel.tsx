import {
  ANCHOR_DOCKS,
  type AnchorDock,
  DEFAULT_STRINGS,
  type Placement,
  type Strings,
} from "@interlacejs/core";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { formatTime, parseTime } from "../time-format";
import { COLORS, RADIUS, SPACE, TYPE } from "../tokens";
import {
  type ContentTypeOption,
  ContentTypePicker,
} from "./content-type-picker";
import { PlacementInputs } from "./placement-editor";
import { Button, Field, SectionHeading, useInterlaceStyles } from "./ui";

/**
 * Localized strings consumed by `InspectorPanel`. Extends the core
 * `Strings` so a host passing a single translation table covers every
 * editor surface.
 */
export interface InspectorPanelStrings extends Strings {
  /** Heading for the panel (hidden when the panel sits inside a list row). */
  inspectorHeading: string;
  /** Label above the title input. */
  titleLabel: string;
  /** Label for the delete button. */
  deleteLabel: string;
  /** Label for the blocking / non-blocking choice. */
  hookTypeLabel: string;
  /** Rendered value for a blocking interaction's type row. */
  blockingTypeLabel: string;
  /** Rendered value for a non-blocking interaction's type row. */
  nonBlockingTypeLabel: string;
  /** Label above a blocking interaction's time input. */
  timestampLabel: string;
  /** Label above a non-blocking interaction's start input. */
  startLabel: string;
  /**
   * Label above a non-blocking interaction's end input.
   *
   * @deprecated Non-blocking interactions are edited by duration
   * (`durationLabel`). Retained for hosts passing it.
   */
  endLabel: string;
  /** Label above a non-blocking interaction's duration input. */
  durationLabel: string;
  /** Help text under the time inputs. */
  timeHint: string;
  /** Shown under a time input holding text that is not a time. */
  invalidTimeLabel: string;
  /** Label above the position inputs. */
  placementLabel: string;
  /** Label above the content type row. */
  contentTypeLabel: string;
  /** Heading above the content editor. */
  contentLabel: string;
  /** Placeholder for the title input. */
  titlePlaceholder: string;
  /** Help text under the title input. */
  titleHint: string;
  /** Description of the blocking type, shown in the type switch. */
  blockingTypeDescription: string;
  /** Description of the non-blocking type, shown in the type switch. */
  nonBlockingTypeDescription: string;
  /** Help text under the position inputs. */
  placementHint: string;
  /** Summary of the collapsed section holding time and position. */
  advancedLabel: string;
  /** Button that reveals the content type choices for a typed interaction. */
  changeContentTypeLabel: string;
  /** Warning shown while changing an existing interaction's content type. */
  changeContentTypeWarning: string;
  /** Button that cancels changing the content type. */
  cancelChangeContentTypeLabel: string;
  /** Heading for the list of problems with this interaction. */
  issuesHeading: string;
  /** Label above a blocking interaction's skip setting. */
  allowSkipLabel: string;
  /** Label of the anchor position choice (overlays). */
  dockLabel: string;
  dockBottomLabel: string;
  dockLeftLabel: string;
  dockRightLabel: string;
  /** Hint under the anchor position choice. */
  dockHint: string;
  /** Choice that lets viewers skip a blocking interaction. */
  allowSkipOnLabel: string;
  /** Choice that makes viewers complete a blocking interaction (the default). */
  allowSkipOffLabel: string;
  /** Help text while skipping is allowed. */
  allowSkipOnHint: string;
  /** Help text while skipping is not allowed. */
  allowSkipOffHint: string;
}

export const DEFAULT_INSPECTOR_PANEL_STRINGS: InspectorPanelStrings = {
  ...DEFAULT_STRINGS,
  inspectorHeading: "Interaction details",
  titleLabel: "Title",
  deleteLabel: "Delete interaction",
  hookTypeLabel: "Behaviour",
  blockingTypeLabel: "Blocking",
  nonBlockingTypeLabel: "Non-blocking",
  timestampLabel: "Pauses at",
  startLabel: "Starts at",
  endLabel: "Ends at",
  durationLabel: "Duration",
  timeHint: "Minutes and seconds, e.g. 3:05.",
  invalidTimeLabel: "Use minutes and seconds, e.g. 3:05",
  placementLabel: "Position (%)",
  contentTypeLabel: "Interaction type",
  contentLabel: "Content",
  titlePlaceholder: "e.g. Check your understanding",
  titleHint: "Students see this above the content.",
  blockingTypeDescription: "Pauses the video until answered",
  nonBlockingTypeDescription: "Docks on the video until opened or closed",
  placementHint: "Drag the box on the video, or type exact values.",
  advancedLabel: "Advanced",
  changeContentTypeLabel: "Change type",
  changeContentTypeWarning:
    "Choosing a different type clears this interaction's content.",
  cancelChangeContentTypeLabel: "Keep current type",
  issuesHeading: "This interaction needs attention",
  allowSkipLabel: "Skip",
  dockLabel: "Anchor position",
  dockBottomLabel: "Bottom",
  dockLeftLabel: "Left half",
  dockRightLabel: "Right half",
  dockHint:
    "The anchor slides in at the start time and stays until the student opens or closes it. A side position splits the video in two.",
  allowSkipOnLabel: "Allow",
  allowSkipOffLabel: "Don't allow",
  allowSkipOnHint: "Students can skip this and carry on watching.",
  allowSkipOffHint: "Students must complete this before the video continues.",
};

export interface InspectorPanelEntry {
  id: string;
  title: string;
  hookType: "blocking" | "non-blocking";
  /** Anchor time for a blocking interaction (seconds). */
  timestamp?: number;
  /** Whether viewers may skip a blocking interaction. */
  allowSkip?: boolean;
  /** Range start for a non-blocking interaction (seconds). */
  start?: number;
  /** Range end for a non-blocking interaction (seconds). */
  end?: number;
  /** Total video duration (bounds for the time inputs). */
  videoDuration: number;
  /**
   * The interaction's resolved content type id, or `null` while it is
   * pending (newly created, content type not yet chosen).
   */
  contentTypeId: string | null;
  /** Registered content type ids (drives the picker for pending interactions). */
  registeredTypes: string[];
  /** Readable names/descriptions for the picker; ids are used when omitted. */
  contentTypeOptions?: ContentTypeOption[];
  /** Problems to fix before this interaction can be saved. */
  issues?: string[];
}

export interface InspectorPanelProps {
  entry: InspectorPanelEntry;
  onTitleChange: (title: string) => void;
  onTimeChange: (updates: {
    timestamp?: number;
    start?: number;
    end?: number;
  }) => void;
  /** Called when a pending interaction's content type is chosen (materializes it). */
  onContentTypeSelect: (contentTypeId: string) => void;
  placement?: Placement;
  onPlacementChange?: (placement: Placement) => void;
  onDelete: () => void;
  /**
   * Switches between blocking and non-blocking. When omitted the type is
   * shown read-only.
   */
  onHookTypeChange?: (hookType: "blocking" | "non-blocking") => void;
  /**
   * Turns skipping on or off for a blocking interaction. When omitted the
   * skip setting is not shown.
   */
  onAllowSkipChange?: (allowSkip: boolean) => void;
  /** Where an overlay's anchor docks (non-blocking only). */
  dock?: AnchorDock;
  onDockChange?: (dock: AnchorDock) => void;
  /**
   * The content editor, rendered right after the content type (the
   * editor passes its `ContentTypeEditor`). Omit while there is no type.
   */
  content?: React.ReactNode;
  /**
   * Hides the heading and the title input, for hosts that show the title
   * elsewhere (the interactions list shows it in each row's heading).
   */
  embedded?: boolean;
  strings?: Partial<InspectorPanelStrings>;
}

/**
 * A mm:ss time input. Edits are kept as text while typing and committed
 * on blur or Enter (whole seconds); text that is not a time is flagged
 * and reverts on blur.
 */
/** A small video frame with the anchor's docked area filled. */
function DockIcon({ dock }: { dock: AnchorDock }) {
  const fill =
    dock === "bottom"
      ? { x: 1, y: 9, width: 18, height: 4 }
      : { x: dock === "left" ? 1 : 10, y: 1, width: 9, height: 12 };
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true">
      <rect
        x="0.5"
        y="0.5"
        width="19"
        height="13"
        rx="2"
        fill="none"
        stroke="currentColor"
        opacity="0.6"
      />
      <rect {...fill} rx="1" fill="currentColor" />
    </svg>
  );
}

function TimeInput({
  id,
  describedBy,
  testId,
  value,
  max,
  invalidLabel,
  onCommit,
}: {
  id: string;
  describedBy: string | undefined;
  testId: string;
  value: number;
  max?: number;
  invalidLabel: string;
  onCommit: (seconds: number) => void;
}) {
  const formatted = formatTime(value);
  const [draft, setDraft] = useState<string | null>(null);
  // A new value from outside (timeline drag, clamping) replaces the draft.
  useEffect(() => setDraft(null), [formatted]);
  const text = draft ?? formatted;
  const parsed = parseTime(text);
  const invalid = draft !== null && parsed === null;
  const commit = () => {
    if (draft === null) return;
    if (parsed !== null) {
      onCommit(max !== undefined && max > 0 ? Math.min(parsed, max) : parsed);
    }
    setDraft(null);
  };
  return (
    <>
      <input
        id={id}
        type="text"
        className="interlace-input"
        inputMode="numeric"
        autoComplete="off"
        placeholder="0:00"
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        data-testid={testId}
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            setDraft(null);
          }
        }}
      />
      {invalid ? (
        <span
          className="interlace-hint"
          role="alert"
          style={{ color: COLORS.errorText }}
        >
          {invalidLabel}
        </span>
      ) : null}
    </>
  );
}

/**
 * InspectorPanel - the edit form for one interaction, in the order an
 * author fills it in: content type → content → blocking / non-blocking
 * (and the skip setting for blocking) → a collapsed "Advanced" section
 * with the time and position. The title is edited in the interactions
 * list's row heading when `embedded`; standalone hosts get a title input.
 */
export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  entry,
  onTitleChange,
  onTimeChange,
  onContentTypeSelect,
  placement,
  onPlacementChange,
  onDelete,
  onHookTypeChange,
  onAllowSkipChange,
  dock = "bottom",
  onDockChange,
  content,
  embedded = false,
  strings: stringsOverride,
}) => {
  useInterlaceStyles();
  const [changingType, setChangingType] = useState(false);
  const strings = { ...DEFAULT_INSPECTOR_PANEL_STRINGS, ...stringsOverride };
  const onDeleteRef = useRef(onDelete);
  onDeleteRef.current = onDelete;

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      // Delete via keyboard, mirroring the button affordance. Only when
      // the panel itself (not a field or a content editor) has focus.
      if (e.key === "Delete" || e.key === "Backspace") {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onDeleteRef.current();
      }
    },
    [],
  );

  const isBlocking = entry.hookType === "blocking";
  const showPicker = entry.contentTypeId === null || changingType;
  const selectedOption = entry.contentTypeOptions?.find(
    (option) => option.id === entry.contentTypeId,
  );
  const start = entry.start ?? 0;
  const end = entry.end ?? start;
  const span = Math.max(1, end - start);
  const maxTime = entry.videoDuration || undefined;

  return (
    <div
      className="inspector-panel"
      data-testid="inspector-panel"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: SPACE[4],
        fontSize: TYPE.sm,
        outline: "none",
      }}
    >
      {!embedded ? (
        <SectionHeading>{strings.inspectorHeading}</SectionHeading>
      ) : null}

      {!embedded ? (
        <Field label={strings.titleLabel} hint={strings.titleHint}>
          {({ id, describedBy }) => (
            <input
              id={id}
              type="text"
              className="interlace-input"
              data-testid="inspector-panel-title"
              value={entry.title}
              placeholder={strings.titlePlaceholder}
              aria-describedby={describedBy}
              onChange={(e) => onTitleChange(e.target.value)}
            />
          )}
        </Field>
      ) : null}

      {/* 1. Content type */}
      <div className="interlace-field">
        <span className="interlace-label">{strings.contentTypeLabel}</span>
        {showPicker ? (
          <>
            {changingType ? (
              <p
                className="interlace-hint"
                style={{ color: COLORS.warningText }}
              >
                {strings.changeContentTypeWarning}
              </p>
            ) : null}
            <ContentTypePicker
              registeredTypes={entry.registeredTypes}
              options={entry.contentTypeOptions}
              selectedType={entry.contentTypeId ?? null}
              label={strings.contentTypeLabel}
              onSelect={(typeId) => {
                setChangingType(false);
                if (typeId !== entry.contentTypeId) onContentTypeSelect(typeId);
              }}
            />
            {changingType ? (
              <div>
                <Button variant="ghost" onClick={() => setChangingType(false)}>
                  {strings.cancelChangeContentTypeLabel}
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: SPACE[2],
              padding: `${SPACE[2]}px ${SPACE[3]}px`,
              border: `1px solid ${COLORS.border}`,
              borderRadius: RADIUS.md,
              background: COLORS.surface,
            }}
          >
            <span style={{ display: "grid", gap: 2 }}>
              <strong data-testid="inspector-panel-content-type">
                {selectedOption?.label ?? entry.contentTypeId}
              </strong>
              {selectedOption?.description ? (
                <span style={{ color: COLORS.textMuted }}>
                  {selectedOption.description}
                </span>
              ) : null}
            </span>
            <Button
              variant="ghost"
              onClick={() => setChangingType(true)}
              data-testid="inspector-panel-change-type"
            >
              {strings.changeContentTypeLabel}
            </Button>
          </div>
        )}
      </div>

      {/* 2. Content */}
      {content && !showPicker ? (
        <div
          className="interlace-field"
          data-testid="inspector-panel-content"
          style={{ gap: SPACE[2] }}
        >
          {content}
        </div>
      ) : null}

      {/* 3. Blocking / non-blocking, and skip for blocking */}
      <div className="interlace-field">
        <span className="interlace-label" id={`${entry.id}-type-label`}>
          {strings.hookTypeLabel}
        </span>
        {onHookTypeChange ? (
          <div
            role="radiogroup"
            aria-labelledby={`${entry.id}-type-label`}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: SPACE[2],
            }}
          >
            {(
              [
                [
                  "blocking",
                  strings.blockingTypeLabel,
                  strings.blockingTypeDescription,
                ],
                [
                  "non-blocking",
                  strings.nonBlockingTypeLabel,
                  strings.nonBlockingTypeDescription,
                ],
              ] as const
            ).map(([value, label, description]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={entry.hookType === value}
                className="interlace-choice interlace-focusable"
                data-testid={`inspector-panel-type-${value}`}
                onClick={() => {
                  if (entry.hookType !== value) onHookTypeChange(value);
                }}
                style={{ flexDirection: "column", gap: 2 }}
              >
                <span style={{ fontSize: TYPE.sm, fontWeight: 600 }}>
                  {label}
                </span>
                <span style={{ fontSize: TYPE.sm, color: COLORS.textMuted }}>
                  {description}
                </span>
              </button>
            ))}
          </div>
        ) : null}
        <span
          data-testid="inspector-panel-type"
          style={
            onHookTypeChange
              ? {
                  position: "absolute",
                  width: 1,
                  height: 1,
                  overflow: "hidden",
                  clip: "rect(0 0 0 0)",
                }
              : { fontWeight: 600 }
          }
        >
          {isBlocking
            ? strings.blockingTypeLabel
            : strings.nonBlockingTypeLabel}
        </span>
      </div>

      {isBlocking && onAllowSkipChange ? (
        <div className="interlace-field">
          <span className="interlace-label" id={`${entry.id}-skip-label`}>
            {strings.allowSkipLabel}
          </span>
          <div
            role="radiogroup"
            aria-labelledby={`${entry.id}-skip-label`}
            style={{ display: "flex", gap: SPACE[2] }}
          >
            {(
              [
                [false, strings.allowSkipOffLabel],
                [true, strings.allowSkipOnLabel],
              ] as const
            ).map(([value, label]) => (
              <button
                key={String(value)}
                type="button"
                role="radio"
                aria-checked={(entry.allowSkip ?? false) === value}
                className="interlace-choice interlace-focusable"
                data-testid={`inspector-panel-skip-${value ? "allow" : "deny"}`}
                onClick={() => {
                  if ((entry.allowSkip ?? false) !== value)
                    onAllowSkipChange(value);
                }}
                style={{
                  width: "auto",
                  padding: `${SPACE[1]}px ${SPACE[3]}px`,
                  fontSize: TYPE.sm,
                  fontWeight: 600,
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="interlace-hint" data-testid="inspector-panel-skip-hint">
            {entry.allowSkip
              ? strings.allowSkipOnHint
              : strings.allowSkipOffHint}
          </p>
        </div>
      ) : null}

      {!isBlocking && onDockChange ? (
        <div className="interlace-field" data-testid="inspector-panel-dock">
          <span className="interlace-label" id={`${entry.id}-dock-label`}>
            {strings.dockLabel}
          </span>
          <div
            role="radiogroup"
            aria-labelledby={`${entry.id}-dock-label`}
            style={{ display: "flex", flexWrap: "wrap", gap: SPACE[2] }}
          >
            {ANCHOR_DOCKS.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={dock === value}
                className="interlace-choice interlace-focusable"
                data-testid={`inspector-panel-dock-${value}`}
                onClick={() => {
                  if (dock !== value) onDockChange(value);
                }}
                style={{
                  width: "auto",
                  alignItems: "center",
                  padding: `${SPACE[1]}px ${SPACE[3]}px`,
                  fontSize: TYPE.sm,
                  fontWeight: 600,
                }}
              >
                <DockIcon dock={value} />
                {
                  {
                    bottom: strings.dockBottomLabel,
                    left: strings.dockLeftLabel,
                    right: strings.dockRightLabel,
                  }[value]
                }
              </button>
            ))}
          </div>
          <p className="interlace-hint">{strings.dockHint}</p>
        </div>
      ) : null}

      {/* 4. Advanced: time and position */}
      <details
        className="inspector-panel-advanced"
        data-testid="inspector-panel-advanced"
        style={{
          border: `1px solid ${COLORS.border}`,
          borderRadius: RADIUS.md,
          padding: `${SPACE[2]}px ${SPACE[3]}px`,
          background: COLORS.surface,
        }}
      >
        <summary
          className="interlace-label interlace-focusable"
          data-testid="inspector-panel-advanced-toggle"
          style={{ cursor: "pointer", padding: `${SPACE[1]}px 0` }}
        >
          {strings.advancedLabel}
        </summary>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: SPACE[3],
            paddingTop: SPACE[3],
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
              gap: SPACE[3],
            }}
          >
            {isBlocking ? (
              <Field label={strings.timestampLabel} hint={strings.timeHint}>
                {({ id, describedBy }) => (
                  <TimeInput
                    id={id}
                    describedBy={describedBy}
                    testId="inspector-panel-timestamp"
                    value={entry.timestamp ?? 0}
                    max={maxTime}
                    invalidLabel={strings.invalidTimeLabel}
                    onCommit={(timestamp) => onTimeChange({ timestamp })}
                  />
                )}
              </Field>
            ) : (
              <Field label={strings.startLabel} hint={strings.timeHint}>
                {({ id, describedBy }) => (
                  <TimeInput
                    id={id}
                    describedBy={describedBy}
                    testId="inspector-panel-start"
                    value={start}
                    max={maxTime}
                    invalidLabel={strings.invalidTimeLabel}
                    // The stored span is kept; the anchor ignores it.
                    onCommit={(next) =>
                      onTimeChange({ start: next, end: next + span })
                    }
                  />
                )}
              </Field>
            )}
          </div>

          {isBlocking && placement && onPlacementChange ? (
            <div
              className="interlace-field"
              role="group"
              aria-label={strings.placementLabel}
            >
              <span className="interlace-label">{strings.placementLabel}</span>
              <PlacementInputs
                placement={placement}
                onPlacementChange={onPlacementChange}
              />
              <p className="interlace-hint">{strings.placementHint}</p>
            </div>
          ) : null}
        </div>
      </details>

      <div>
        <Button
          variant="danger"
          onClick={onDelete}
          data-testid="inspector-panel-delete"
          // Normal weight at rest: a destructive action, not a primary one.
          style={{ fontWeight: 400 }}
        >
          {strings.deleteLabel}
        </Button>
      </div>
    </div>
  );
};
