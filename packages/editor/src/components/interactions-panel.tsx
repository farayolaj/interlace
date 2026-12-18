import React, { useEffect, useRef, useState } from "react";
import { formatTime } from "../time-format";
import { COLORS, RADIUS, SPACE, TYPE } from "../tokens";
import { SectionHeading, useInterlaceStyles } from "./ui";

export interface InteractionsPanelStrings {
  /** Heading above the list. */
  heading: string;
  /** Shown while there are no interactions. */
  emptyLabel: string;
  /** Name shown for an interaction without a title. */
  untitledLabel: string;
  /** Accessible label for the pen button; `{title}` is replaced. */
  renameLabel: string;
  /** Accessible label for the title input while renaming. */
  titleInputLabel: string;
  /** @deprecated Rows no longer carry a "needs attention" badge. */
  needsAttentionLabel: string;
  /** Lead-in of the banner listing what blocked a Save. */
  saveBlockedLabel: string;
  /** Short type label for blocking interactions. */
  blockingLabel: string;
  /** Short type label for non-blocking interactions. */
  nonBlockingLabel: string;
}

export const DEFAULT_INTERACTIONS_PANEL_STRINGS: InteractionsPanelStrings = {
  heading: "Interactions",
  emptyLabel:
    "No interactions yet. Move the playhead to where one should appear, then choose Add interaction on the timeline.",
  untitledLabel: "Untitled interaction",
  renameLabel: "Rename {title}",
  titleInputLabel: "Interaction title",
  needsAttentionLabel: "Needs attention",
  saveBlockedLabel: "Fix these before saving:",
  blockingLabel: "Pauses video",
  nonBlockingLabel: "Overlay",
};

export interface InteractionsPanelEntry {
  id: string;
  title: string;
  hookType: "blocking" | "non-blocking";
  /** Pause time (blocking) or start time (non-blocking), in seconds. */
  time: number;
  /** @deprecated Overlays stay until dismissed; only their start is shown. */
  end?: number;
  /** Problems that block saving. */
  issues?: string[];
}

export interface InteractionsPanelProps {
  entries: InteractionsPanelEntry[];
  /** The expanded interaction (also the one selected on the timeline). */
  expandedId: string | null;
  /** Expands an interaction, or collapses all with `null`. */
  onToggle: (id: string | null) => void;
  onTitleChange: (id: string, title: string) => void;
  /** The edit form for the expanded interaction. */
  renderBody: (id: string) => React.ReactNode;
  /** Shows the "fix before saving" banner. */
  saveBlocked?: boolean;
  strings?: Partial<InteractionsPanelStrings>;
}

function PenIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{
        flex: "none",
        transform: open ? "rotate(90deg)" : undefined,
        transition: "transform 120ms ease",
      }}
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

/** The row heading's title, editable in place with the pen button. */
function EditableTitle({
  title,
  untitledLabel,
  renameLabel,
  inputLabel,
  testIdPrefix,
  onChange,
}: {
  title: string;
  untitledLabel: string;
  renameLabel: string;
  inputLabel: string;
  testIdPrefix: string;
  onChange: (title: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (draft !== null) inputRef.current?.select();
    // Select once, when editing starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft !== null]);

  if (draft !== null) {
    const commit = () => {
      const next = draft.trim();
      if (next && next !== title) onChange(next);
      setDraft(null);
    };
    return (
      <input
        ref={inputRef}
        type="text"
        className="interlace-input"
        aria-label={inputLabel}
        data-testid={`${testIdPrefix}-title-input`}
        value={draft}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            setDraft(null);
          }
        }}
        style={{ minHeight: 28, padding: "2px 8px", fontWeight: 600 }}
      />
    );
  }

  const shown = title.trim() || untitledLabel;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: SPACE[1],
        minWidth: 0,
      }}
    >
      <span
        data-testid={`${testIdPrefix}-title`}
        style={{
          fontWeight: 600,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          color: title.trim() ? COLORS.text : COLORS.textMuted,
        }}
      >
        {shown}
      </span>
      <button
        type="button"
        className="interlace-btn interlace-btn--ghost interlace-focusable"
        aria-label={renameLabel.replace("{title}", shown)}
        data-testid={`${testIdPrefix}-rename`}
        onClick={(e) => {
          e.stopPropagation();
          setDraft(title);
        }}
        style={{ minHeight: 24, width: 24, padding: 0, flex: "none" }}
      >
        <PenIcon />
      </button>
    </span>
  );
}

/**
 * InteractionsPanel - the permanent list of interactions, sorted by time.
 * Each row's heading shows the title (renamed in place with the pen
 * button), the time and the type; expanding a row shows its edit form.
 * One row is expanded at a time and it follows the timeline selection.
 * After a blocked Save, a banner lists each interaction's problems (its
 * name opens it) and those rows get a warning border.
 */
export const InteractionsPanel: React.FC<InteractionsPanelProps> = ({
  entries,
  expandedId,
  onToggle,
  onTitleChange,
  renderBody,
  saveBlocked = false,
  strings: stringsOverride,
}) => {
  useInterlaceStyles();
  const strings = { ...DEFAULT_INTERACTIONS_PANEL_STRINGS, ...stringsOverride };
  const sorted = [...entries].sort((a, b) => a.time - b.time);
  const rowRefs = useRef(new Map<string, HTMLElement>());

  // Bring the expanded row into view when it changes (e.g. picked on the
  // timeline), without scrolling for edits inside it.
  useEffect(() => {
    if (!expandedId) return;
    const row = rowRefs.current.get(expandedId);
    row?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [expandedId]);

  const issueCount = entries.filter((e) => (e.issues ?? []).length > 0).length;

  return (
    <section
      className="interlace-interactions"
      data-testid="interactions-panel"
      aria-label={strings.heading}
      style={{ display: "flex", flexDirection: "column", gap: SPACE[3] }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: SPACE[2],
        }}
      >
        <SectionHeading>
          {strings.heading}
          {entries.length > 0 ? (
            <span
              className="interlace-badge interlace-badge--neutral"
              style={{ marginLeft: SPACE[2] }}
            >
              {entries.length}
            </span>
          ) : null}
        </SectionHeading>
      </div>

      {saveBlocked && issueCount > 0 ? (
        <div
          role="alert"
          data-testid="interactions-panel-save-blocked"
          style={{
            padding: `${SPACE[2]}px ${SPACE[3]}px`,
            borderRadius: RADIUS.md,
            background: COLORS.warningBg,
            border: `1px solid ${COLORS.warningBorder}`,
            color: COLORS.warningText,
            fontSize: TYPE.sm,
            fontWeight: 600,
          }}
        >
          {strings.saveBlockedLabel}
          <ul style={{ margin: `${SPACE[1]}px 0 0`, paddingLeft: SPACE[4] }}>
            {sorted
              .filter((entry) => (entry.issues ?? []).length > 0)
              .map((entry) => (
                <li key={entry.id} style={{ fontWeight: 400 }}>
                  <button
                    type="button"
                    className="interlace-focusable"
                    data-testid={`interactions-panel-issue-${entry.id}`}
                    onClick={() => onToggle(entry.id)}
                    style={{
                      padding: 0,
                      border: "none",
                      background: "none",
                      color: "inherit",
                      font: "inherit",
                      fontWeight: 600,
                      textDecoration: "underline",
                      cursor: "pointer",
                    }}
                  >
                    {entry.title.trim() || strings.untitledLabel}
                  </button>
                  : {(entry.issues ?? []).join(", ")}
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      {sorted.length === 0 ? (
        <p
          className="interlace-hint"
          data-testid="interactions-panel-empty"
          style={{
            padding: SPACE[4],
            border: `1px dashed ${COLORS.borderStrong}`,
            borderRadius: RADIUS.md,
            textAlign: "center",
          }}
        >
          {strings.emptyLabel}
        </p>
      ) : (
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: SPACE[2],
          }}
        >
          {sorted.map((entry) => {
            const open = entry.id === expandedId;
            const issues = entry.issues ?? [];
            const bodyId = `interaction-${entry.id}-body`;
            const testIdPrefix = `interaction-${entry.id}`;
            const timeText = formatTime(entry.time);
            return (
              <li
                key={entry.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(entry.id, el);
                  else rowRefs.current.delete(entry.id);
                }}
                data-testid={`${testIdPrefix}-row`}
                data-expanded={open}
                style={{
                  border: `1px solid ${
                    open
                      ? COLORS.accent
                      : issues.length > 0 && saveBlocked
                        ? COLORS.warningBorder
                        : COLORS.border
                  }`,
                  borderRadius: RADIUS.md,
                  background: COLORS.surfaceRaised,
                  overflow: "hidden",
                }}
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={open}
                  aria-controls={open ? bodyId : undefined}
                  className="interlace-focusable"
                  data-testid={`${testIdPrefix}-header`}
                  onClick={() => onToggle(open ? null : entry.id)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onToggle(open ? null : entry.id);
                    }
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: SPACE[2],
                    padding: `${SPACE[2]}px ${SPACE[3]}px`,
                    cursor: "pointer",
                    background: open ? COLORS.accentLighter : undefined,
                    fontSize: TYPE.sm,
                  }}
                >
                  <Chevron open={open} />
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <EditableTitle
                      title={entry.title}
                      untitledLabel={strings.untitledLabel}
                      renameLabel={strings.renameLabel}
                      inputLabel={strings.titleInputLabel}
                      testIdPrefix={testIdPrefix}
                      onChange={(title) => onTitleChange(entry.id, title)}
                    />
                  </span>
                  <span
                    style={{
                      flex: "none",
                      color: COLORS.textMuted,
                      fontSize: TYPE.xs,
                    }}
                  >
                    {entry.hookType === "blocking"
                      ? strings.blockingLabel
                      : strings.nonBlockingLabel}
                  </span>
                  <span
                    className="interlace-badge interlace-badge--neutral"
                    data-testid={`${testIdPrefix}-time`}
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {timeText}
                  </span>
                </div>
                {open ? (
                  <div
                    id={bodyId}
                    data-testid={`${testIdPrefix}-body`}
                    style={{
                      padding: SPACE[3],
                      borderTop: `1px solid ${COLORS.border}`,
                      background: COLORS.surface,
                    }}
                  >
                    {renderBody(entry.id)}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
