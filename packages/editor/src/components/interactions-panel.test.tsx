import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  InteractionsPanel,
  type InteractionsPanelEntry,
  type InteractionsPanelProps,
} from "./interactions-panel";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ENTRIES: InteractionsPanelEntry[] = [
  { id: "late", title: "Late quiz", hookType: "blocking", time: 125 },
  {
    id: "range",
    title: "Poll",
    hookType: "non-blocking",
    time: 20,
    end: 35,
  },
  { id: "early", title: "", hookType: "blocking", time: 5 },
];

function renderPanel(overrides: Partial<InteractionsPanelProps> = {}) {
  const props: InteractionsPanelProps = {
    entries: ENTRIES,
    expandedId: null,
    onToggle: vi.fn(),
    onTitleChange: vi.fn(),
    renderBody: (id) => <div data-testid="body-content">body {id}</div>,
    ...overrides,
  };
  const utils = render(<InteractionsPanel {...props} />);
  return { ...utils, props };
}

describe("InteractionsPanel", () => {
  it("shows an empty state without interactions", () => {
    renderPanel({ entries: [] });
    expect(screen.getByTestId("interactions-panel-empty")).toHaveTextContent(
      "No interactions yet",
    );
  });

  it("lists rows sorted by time with a count", () => {
    renderPanel();
    const rows = screen.getAllByTestId(/^interaction-.+-row$/);
    expect(rows.map((row) => row.getAttribute("data-testid"))).toEqual([
      "interaction-early-row",
      "interaction-range-row",
      "interaction-late-row",
    ]);
    expect(screen.getByTestId("interactions-panel")).toHaveTextContent(
      "Interactions3",
    );
  });

  it("shows the title (or Untitled interaction), type and m:ss time", () => {
    renderPanel();
    expect(screen.getByTestId("interaction-early-title")).toHaveTextContent(
      "Untitled interaction",
    );
    expect(screen.getByTestId("interaction-late-title")).toHaveTextContent(
      "Late quiz",
    );
    expect(screen.getByTestId("interaction-early-time")).toHaveTextContent(
      "0:05",
    );
    expect(screen.getByTestId("interaction-late-time")).toHaveTextContent(
      "2:05",
    );
    // Overlays show only their start: the anchor stays until dismissed.
    expect(screen.getByTestId("interaction-range-time")).toHaveTextContent(
      /^0:20$/,
    );
    expect(screen.getByTestId("interaction-late-header")).toHaveTextContent(
      "Pauses video",
    );
    expect(screen.getByTestId("interaction-range-header")).toHaveTextContent(
      "Overlay",
    );
  });

  it("expands only the row matching expandedId and renders its body", () => {
    renderPanel({ expandedId: "range" });
    expect(screen.getByTestId("interaction-range-header")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByTestId("interaction-late-header")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByTestId("interaction-range-body")).toHaveTextContent(
      "body range",
    );
    expect(screen.getAllByTestId("body-content")).toHaveLength(1);
  });

  it("toggles rows by click and by Enter/Space", () => {
    const { props } = renderPanel({ expandedId: "range" });
    fireEvent.click(screen.getByTestId("interaction-late-header"));
    expect(props.onToggle).toHaveBeenLastCalledWith("late");
    fireEvent.click(screen.getByTestId("interaction-range-header"));
    expect(props.onToggle).toHaveBeenLastCalledWith(null);
    fireEvent.keyDown(screen.getByTestId("interaction-early-header"), {
      key: "Enter",
    });
    expect(props.onToggle).toHaveBeenLastCalledWith("early");
    fireEvent.keyDown(screen.getByTestId("interaction-early-header"), {
      key: " ",
    });
    expect(props.onToggle).toHaveBeenCalledTimes(4);
  });

  it("renames with the pen button: Enter commits trimmed text without toggling", () => {
    const { props } = renderPanel();
    const pen = screen.getByTestId("interaction-late-rename");
    expect(pen).toHaveAccessibleName("Rename Late quiz");
    fireEvent.click(pen);
    expect(props.onToggle).not.toHaveBeenCalled();
    const input = screen.getByTestId("interaction-late-title-input");
    expect(input).toHaveValue("Late quiz");
    fireEvent.change(input, { target: { value: "  Final check  " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(props.onTitleChange).toHaveBeenCalledWith("late", "Final check");
    expect(props.onToggle).not.toHaveBeenCalled();
    expect(screen.queryByTestId("interaction-late-title-input")).toBeNull();
  });

  it("does not commit an empty or unchanged title, and Escape cancels", () => {
    const { props } = renderPanel();
    fireEvent.click(screen.getByTestId("interaction-late-rename"));
    let input = screen.getByTestId("interaction-late-title-input");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.blur(input);
    fireEvent.click(screen.getByTestId("interaction-late-rename"));
    input = screen.getByTestId("interaction-late-title-input");
    fireEvent.blur(input);
    fireEvent.click(screen.getByTestId("interaction-late-rename"));
    input = screen.getByTestId("interaction-late-title-input");
    fireEvent.change(input, { target: { value: "Other" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(props.onTitleChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("interaction-late-title")).toHaveTextContent(
      "Late quiz",
    );
  });

  it("does not tag rows with issues", () => {
    renderPanel({
      entries: [
        { ...ENTRIES[0]!, issues: ["Add a title", "Choose a content type"] },
        ENTRIES[1]!,
      ],
    });
    expect(screen.queryByTestId("interaction-late-attention")).toBeNull();
    expect(screen.queryByText("Needs attention")).toBeNull();
  });

  it("shows the save-blocked banner only after a blocked save with issues", () => {
    const withIssue = [{ ...ENTRIES[0]!, issues: ["Add a title"] }];
    const { rerender, props } = renderPanel({ entries: withIssue });
    expect(screen.queryByTestId("interactions-panel-save-blocked")).toBeNull();

    rerender(<InteractionsPanel {...props} saveBlocked />);
    const banner = screen.getByTestId("interactions-panel-save-blocked");
    expect(banner).toHaveTextContent("Fix these before saving:");
    expect(banner).toHaveTextContent("Late quiz: Add a title");
    fireEvent.click(screen.getByTestId("interactions-panel-issue-late"));
    expect(props.onToggle).toHaveBeenCalledWith("late");

    rerender(
      <InteractionsPanel {...props} entries={[ENTRIES[0]!]} saveBlocked />,
    );
    expect(screen.queryByTestId("interactions-panel-save-blocked")).toBeNull();
  });

  it("applies string overrides", () => {
    renderPanel({
      strings: { heading: "Activities", untitledLabel: "Sans titre" },
    });
    expect(screen.getByTestId("interactions-panel")).toHaveAccessibleName(
      "Activities",
    );
    expect(screen.getByTestId("interaction-early-title")).toHaveTextContent(
      "Sans titre",
    );
  });
});
