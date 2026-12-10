import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InspectorPanel, type InspectorPanelEntry } from "./inspector-panel";
import type { Placement } from "@interlacejs/core";
import type React from "react";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const TYPED_BLOCKING: InspectorPanelEntry = {
  id: "c1",
  title: "Mid-roll quiz",
  hookType: "blocking",
  timestamp: 18,
  videoDuration: 60,
  contentTypeId: "quiz-editor",
  registeredTypes: ["quiz-editor", "poll"],
};

const PENDING_NON_BLOCKING: InspectorPanelEntry = {
  id: "pending-1",
  title: "",
  hookType: "non-blocking",
  start: 30,
  end: 45,
  videoDuration: 60,
  contentTypeId: null,
  registeredTypes: ["quiz-editor", "poll"],
};

const DEFAULT_PLACEMENT: Placement = { x: 50, y: 50, width: 20, height: 20 };

function renderPanel(
  entry: InspectorPanelEntry,
  overrides: {
    onTitleChange?: (title: string) => void;
    onTimeChange?: (updates: {
      timestamp?: number;
      start?: number;
      end?: number;
    }) => void;
    onContentTypeSelect?: (contentTypeId: string) => void;
    placement?: Placement;
    onPlacementChange?: (placement: Placement) => void;
    onDelete?: () => void;
    onHookTypeChange?: (hookType: "blocking" | "non-blocking") => void;
    onAllowSkipChange?: (allowSkip: boolean) => void;
    content?: React.ReactNode;
    embedded?: boolean;
    strings?: Record<string, string>;
  } = {},
) {
  const onTitleChange = vi.fn();
  const onTimeChange = vi.fn();
  const onContentTypeSelect = vi.fn();
  const onDelete = vi.fn();
  const utils = render(
    <InspectorPanel
      entry={entry}
      onTitleChange={overrides.onTitleChange ?? onTitleChange}
      onTimeChange={overrides.onTimeChange ?? onTimeChange}
      onContentTypeSelect={overrides.onContentTypeSelect ?? onContentTypeSelect}
      placement={overrides.placement}
      onPlacementChange={overrides.onPlacementChange}
      onDelete={overrides.onDelete ?? onDelete}
      onHookTypeChange={overrides.onHookTypeChange}
      onAllowSkipChange={overrides.onAllowSkipChange}
      content={overrides.content}
      embedded={overrides.embedded}
      strings={overrides.strings}
    />,
  );
  return {
    ...utils,
    onTitleChange: overrides.onTitleChange ?? onTitleChange,
    onTimeChange: overrides.onTimeChange ?? onTimeChange,
    onContentTypeSelect: overrides.onContentTypeSelect ?? onContentTypeSelect,
    onDelete: overrides.onDelete ?? onDelete,
  };
}

describe("InspectorPanel", () => {
  it("renders the heading, title input, and read-only type row", () => {
    renderPanel(TYPED_BLOCKING);
    expect(screen.getByText("Interaction details")).toBeInTheDocument();
    const input = screen.getByTestId(
      "inspector-panel-title",
    ) as HTMLInputElement;
    expect(input.value).toBe("Mid-roll quiz");
    expect(screen.getByTestId("inspector-panel-type")).toHaveTextContent(
      "Blocking",
    );
  });

  it("shows the current type with a Change type button that reveals the picker", () => {
    const { onContentTypeSelect } = renderPanel(TYPED_BLOCKING);
    // The hook's current type is shown, with a way to change it.
    expect(
      screen.getByTestId("inspector-panel-content-type"),
    ).toHaveTextContent("quiz-editor");

    // Changing warns that content is cleared, then reports the new type
    // (the data reset itself is the parent's concern).
    fireEvent.click(screen.getByTestId("inspector-panel-change-type"));
    expect(
      screen.getByText(/clears this interaction's content/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "poll" }));
    expect(onContentTypeSelect).toHaveBeenCalledWith("poll");
  });

  it("shows the content type picker for a pending hook", () => {
    const { onContentTypeSelect } = renderPanel(PENDING_NON_BLOCKING);
    // The choices are shown straight away for a hook without a type.
    fireEvent.click(screen.getByRole("radio", { name: "poll" }));
    expect(onContentTypeSelect).toHaveBeenCalledWith("poll");
  });

  it("blocking: renders a Pauses at m:ss input, committed on blur", () => {
    const { onTimeChange } = renderPanel(TYPED_BLOCKING);
    expect(screen.getByLabelText("Pauses at")).toBe(
      screen.getByTestId("inspector-panel-timestamp"),
    );
    const input = screen.getByTestId(
      "inspector-panel-timestamp",
    ) as HTMLInputElement;
    expect(input.type).toBe("text");
    expect(input.value).toBe("0:18");
    // A draft while typing: nothing is reported until blur.
    fireEvent.change(input, { target: { value: "0:2" } });
    expect(input.value).toBe("0:2");
    fireEvent.change(input, { target: { value: "0:21" } });
    expect(onTimeChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onTimeChange).toHaveBeenCalledWith({ timestamp: 21 });
    expect(onTimeChange).toHaveBeenCalledTimes(1);
  });

  it("commits a time on Enter", () => {
    const { onTimeChange } = renderPanel(TYPED_BLOCKING);
    const input = screen.getByTestId("inspector-panel-timestamp");
    fireEvent.change(input, { target: { value: "45" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onTimeChange).toHaveBeenCalledWith({ timestamp: 45 });
  });

  it("Escape drops the draft without committing", () => {
    const { onTimeChange } = renderPanel(TYPED_BLOCKING);
    const input = screen.getByTestId(
      "inspector-panel-timestamp",
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "0:40" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.value).toBe("0:18");
    fireEvent.blur(input);
    expect(onTimeChange).not.toHaveBeenCalled();
  });

  it("invalid time text shows a hint, does not commit, and reverts on blur", () => {
    const { onTimeChange } = renderPanel(TYPED_BLOCKING);
    const input = screen.getByTestId(
      "inspector-panel-timestamp",
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "abc" } });
    expect(
      screen.getByText("Use minutes and seconds, e.g. 3:05"),
    ).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.blur(input);
    expect(onTimeChange).not.toHaveBeenCalled();
    expect(input.value).toBe("0:18");
    expect(screen.queryByText("Use minutes and seconds, e.g. 3:05")).toBeNull();
  });

  it("clamps a typed time to the video duration", () => {
    const { onTimeChange } = renderPanel(TYPED_BLOCKING);
    const input = screen.getByTestId("inspector-panel-timestamp");
    fireEvent.change(input, { target: { value: "5:00" } });
    fireEvent.blur(input);
    expect(onTimeChange).toHaveBeenCalledWith({ timestamp: 60 });
  });

  it("a new value from outside replaces the shown time", () => {
    const { rerender } = renderPanel(TYPED_BLOCKING);
    const input = screen.getByTestId(
      "inspector-panel-timestamp",
    ) as HTMLInputElement;
    rerender(
      <InspectorPanel
        entry={{ ...TYPED_BLOCKING, timestamp: 75 }}
        onTitleChange={vi.fn()}
        onTimeChange={vi.fn()}
        onContentTypeSelect={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(input.value).toBe("1:15");
  });

  it("non-blocking: renders Starts at and Duration (no end input)", () => {
    renderPanel(PENDING_NON_BLOCKING);
    const start = screen.getByTestId(
      "inspector-panel-start",
    ) as HTMLInputElement;
    const duration = screen.getByTestId(
      "inspector-panel-duration",
    ) as HTMLInputElement;
    expect(screen.getByLabelText("Starts at")).toBe(start);
    expect(screen.getByLabelText("Duration")).toBe(duration);
    expect(start.value).toBe("0:30");
    expect(duration.value).toBe("0:15");
    expect(screen.queryByTestId("inspector-panel-end")).toBeNull();
    expect(screen.queryByTestId("inspector-panel-timestamp")).toBeNull();
  });

  it("non-blocking: one time hint spans and describes both inputs", () => {
    renderPanel(PENDING_NON_BLOCKING);
    const hints = screen.getAllByText("Minutes and seconds, e.g. 3:05.");
    expect(hints).toHaveLength(1);
    const hint = screen.getByTestId("inspector-panel-range-hint");
    expect(hint.style.gridColumn).toBe("1 / -1");
    expect(
      screen.getByTestId("inspector-panel-start"),
    ).toHaveAccessibleDescription("Minutes and seconds, e.g. 3:05.");
    expect(
      screen.getByTestId("inspector-panel-duration"),
    ).toHaveAccessibleDescription("Minutes and seconds, e.g. 3:05.");
  });

  it("non-blocking: moving the start keeps the duration", () => {
    const { onTimeChange } = renderPanel(PENDING_NON_BLOCKING);
    const start = screen.getByTestId("inspector-panel-start");
    fireEvent.change(start, { target: { value: "0:32" } });
    fireEvent.blur(start);
    expect(onTimeChange).toHaveBeenCalledWith({ start: 32, end: 47 });
  });

  it("non-blocking: the duration sets the end from the start, at least 1s", () => {
    const { onTimeChange } = renderPanel(PENDING_NON_BLOCKING);
    const duration = screen.getByTestId("inspector-panel-duration");
    fireEvent.change(duration, { target: { value: "0:20" } });
    fireEvent.blur(duration);
    expect(onTimeChange).toHaveBeenLastCalledWith({ start: 30, end: 50 });
    fireEvent.change(duration, { target: { value: "0" } });
    fireEvent.blur(duration);
    expect(onTimeChange).toHaveBeenLastCalledWith({ start: 30, end: 31 });
  });

  it("keeps the time and position in a collapsed Advanced section", () => {
    renderPanel(TYPED_BLOCKING, {
      placement: DEFAULT_PLACEMENT,
      onPlacementChange: vi.fn(),
    });
    const advanced = screen.getByTestId(
      "inspector-panel-advanced",
    ) as HTMLDetailsElement;
    expect(advanced.tagName).toBe("DETAILS");
    expect(advanced.open).toBe(false);
    expect(advanced.querySelector("summary")).toHaveTextContent("Advanced");
    expect(
      advanced.querySelector('[data-testid="inspector-panel-timestamp"]'),
    ).not.toBeNull();
    expect(
      advanced.querySelector('[data-testid="placement-editor-input-x"]'),
    ).not.toBeNull();
    expect(
      advanced.querySelector('[data-testid="placement-editor-input-y"]'),
    ).not.toBeNull();
    // Fixed-size anchors: no width/height inputs.
    expect(
      advanced.querySelector('[data-testid="placement-editor-input-w"]'),
    ).toBeNull();
  });

  it("orders issues, content type, content, behaviour, skip, advanced, delete", () => {
    renderPanel(
      { ...TYPED_BLOCKING, issues: ["Question 1 needs text"] },
      {
        onHookTypeChange: vi.fn(),
        onAllowSkipChange: vi.fn(),
        content: <div data-testid="content-slot">editor</div>,
      },
    );
    const order = [
      screen.getByText("This interaction needs attention"),
      screen.getByTestId("inspector-panel-content-type"),
      screen.getByTestId("content-slot"),
      screen.getByTestId("inspector-panel-type-blocking"),
      screen.getByTestId("inspector-panel-skip-deny"),
      screen.getByTestId("inspector-panel-advanced"),
      screen.getByTestId("inspector-panel-delete"),
    ];
    for (let i = 1; i < order.length; i++) {
      expect(
        order[i - 1]!.compareDocumentPosition(order[i]!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it("renders the content slot only once a type is chosen", () => {
    renderPanel(PENDING_NON_BLOCKING, {
      content: <div data-testid="content-slot">editor</div>,
    });
    expect(screen.queryByTestId("content-slot")).toBeNull();
    cleanup();
    renderPanel(TYPED_BLOCKING, {
      content: <div data-testid="content-slot">editor</div>,
    });
    expect(screen.getByTestId("inspector-panel-content")).toContainElement(
      screen.getByTestId("content-slot"),
    );
    // While changing type, the picker replaces the content.
    fireEvent.click(screen.getByTestId("inspector-panel-change-type"));
    expect(screen.queryByTestId("content-slot")).toBeNull();
    fireEvent.click(screen.getByText("Keep current type"));
    expect(screen.getByTestId("content-slot")).toBeInTheDocument();
  });

  it("embedded hides the heading and the title input", () => {
    renderPanel(TYPED_BLOCKING, { embedded: true });
    expect(screen.queryByText("Interaction details")).toBeNull();
    expect(screen.queryByTestId("inspector-panel-title")).toBeNull();
    expect(screen.getByTestId("inspector-panel-delete")).toHaveTextContent(
      "Delete interaction",
    );
  });

  it("blocking: the skip setting reports changes and explains the choice", () => {
    const onAllowSkipChange = vi.fn();
    renderPanel(TYPED_BLOCKING, { onAllowSkipChange });
    const deny = screen.getByTestId("inspector-panel-skip-deny");
    const allow = screen.getByTestId("inspector-panel-skip-allow");
    expect(deny).toHaveAttribute("aria-checked", "true");
    expect(allow).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("inspector-panel-skip-hint")).toHaveTextContent(
      "Students must complete this",
    );
    fireEvent.click(deny);
    expect(onAllowSkipChange).not.toHaveBeenCalled();
    fireEvent.click(allow);
    expect(onAllowSkipChange).toHaveBeenCalledWith(true);
  });

  it("non-blocking: no skip setting", () => {
    renderPanel(PENDING_NON_BLOCKING, { onAllowSkipChange: vi.fn() });
    expect(screen.queryByTestId("inspector-panel-skip-allow")).toBeNull();
  });

  it("renders the manual placement inputs when placement is provided", () => {
    const onPlacementChange = vi.fn();
    const { container } = renderPanel(TYPED_BLOCKING, {
      placement: DEFAULT_PLACEMENT,
      onPlacementChange,
    });
    const x = container.querySelector(
      '[data-testid="placement-editor-input-x"]',
    ) as HTMLInputElement;
    expect(x).not.toBeNull();
    fireEvent.change(x, { target: { value: "12" } });
    expect(onPlacementChange).toHaveBeenCalledWith({
      x: 12,
      y: 50,
      width: 20,
      height: 20,
    });
  });

  it("omits the placement inputs when placement is not provided", () => {
    const { container } = renderPanel(TYPED_BLOCKING);
    expect(
      container.querySelector('[data-testid="placement-editor-input-x"]'),
    ).toBeNull();
  });

  it("reports title edits through onTitleChange", () => {
    const { onTitleChange } = renderPanel(TYPED_BLOCKING);
    fireEvent.change(screen.getByTestId("inspector-panel-title"), {
      target: { value: "Renamed" },
    });
    expect(onTitleChange).toHaveBeenCalledWith("Renamed");
  });

  it("delete button calls onDelete", () => {
    const { onDelete } = renderPanel(TYPED_BLOCKING);
    fireEvent.click(screen.getByTestId("inspector-panel-delete"));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("Delete key on the panel (not the input) calls onDelete", () => {
    const { container, onDelete } = renderPanel(TYPED_BLOCKING);
    const panel = container.querySelector(
      '[data-testid="inspector-panel"]',
    ) as HTMLElement;
    fireEvent.keyDown(panel, { key: "Delete" });
    expect(onDelete).toHaveBeenCalledTimes(1);

    // The input's own Delete/Backspace must NOT trigger a delete.
    const input = screen.getByTestId("inspector-panel-title");
    fireEvent.keyDown(input, { key: "Backspace" });
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("applies string overrides", () => {
    renderPanel(TYPED_BLOCKING, {
      strings: {
        inspectorHeading: "Hook",
        titleLabel: "Name",
        deleteLabel: "Remove",
        blockingTypeLabel: "Pauses video",
        timestampLabel: "At (m:ss)",
      },
    });
    expect(screen.getByText("Hook")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toBe(
      screen.getByTestId("inspector-panel-title"),
    );
    expect(screen.getByTestId("inspector-panel-delete")).toHaveTextContent(
      "Remove",
    );
    expect(screen.getByTestId("inspector-panel-type")).toHaveTextContent(
      "Pauses video",
    );
    expect(screen.getByText("At (m:ss)")).toBeInTheDocument();
  });

  it("shows a type switch when onHookTypeChange is given", () => {
    const onHookTypeChange = vi.fn();
    renderPanel(TYPED_BLOCKING, { onHookTypeChange });
    const nonBlocking = screen.getByRole("radio", { name: /Non-blocking/ });
    expect(screen.getByRole("radio", { name: /^Blocking/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(nonBlocking);
    expect(onHookTypeChange).toHaveBeenCalledWith("non-blocking");
  });

  it("lists the interaction's issues", () => {
    renderPanel({
      ...TYPED_BLOCKING,
      issues: ["Add a title", "Question 1 needs text"],
    });
    expect(
      screen.getByText("This interaction needs attention"),
    ).toBeInTheDocument();
    expect(screen.getByText("Question 1 needs text")).toBeInTheDocument();
  });

  it("shows readable content type names", () => {
    renderPanel({
      ...TYPED_BLOCKING,
      contentTypeOptions: [
        { id: "quiz-editor", label: "Quiz", description: "Questions" },
      ],
    });
    expect(
      screen.getByTestId("inspector-panel-content-type"),
    ).toHaveTextContent("Quiz");
    expect(screen.getByText("Questions")).toBeInTheDocument();
  });
});
