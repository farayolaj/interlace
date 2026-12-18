import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OverlayLayer } from "./overlay-layer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Lets entrance/exit animations run (jsdom has no matchMedia). */
function allowMotion() {
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({ matches: query.includes("no-preference") }) as MediaQueryList,
  );
}

function makeItem(id: string, dock?: "bottom" | "left" | "right") {
  return {
    content: { getId: () => id, getTitle: () => `Title ${id}`, open: vi.fn() },
    hook: {
      type: "non-blocking",
      start: 0,
      end: 1,
      placement: { x: 0, y: 0, width: 10, height: 10 },
      revealBehavior: "click",
      ...(dock ? { dock } : {}),
    },
  };
}

const state = (ids: string[]) => ({
  visibleAnchorIds: ids,
  completedTagIds: [],
  openedContentIds: [],
});

describe("OverlayLayer anchors", () => {
  it("shows one anchor: the newest", () => {
    render(
      <OverlayLayer
        renderState={state(["a", "b"])}
        items={[makeItem("a"), makeItem("b")]}
      />,
    );
    const anchors = screen.getAllByTestId("interlace-anchor");
    expect(anchors).toHaveLength(1);
    expect(anchors[0]).toHaveAttribute("data-content-id", "b");
  });

  it("closing hides the anchor and reports the dismissal", () => {
    const onAnchorDismiss = vi.fn();
    const onAnchorClick = vi.fn();
    render(
      <OverlayLayer
        renderState={state(["a"])}
        items={[makeItem("a")]}
        onAnchorDismiss={onAnchorDismiss}
        onAnchorClick={onAnchorClick}
      />,
    );
    fireEvent.click(screen.getByTestId("interlace-anchor-close"));
    expect(screen.queryByTestId("interlace-anchor")).toBeNull();
    expect(onAnchorDismiss).toHaveBeenCalledWith("a");
    expect(onAnchorClick).not.toHaveBeenCalled();
  });

  it("opening hides the anchor too", () => {
    const item = makeItem("a");
    const onAnchorDismiss = vi.fn();
    const onAnchorClick = vi.fn();
    render(
      <OverlayLayer
        renderState={state(["a"])}
        items={[item]}
        onAnchorDismiss={onAnchorDismiss}
        onAnchorClick={onAnchorClick}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Title a — Open" }));
    expect(item.content.open).toHaveBeenCalled();
    expect(onAnchorClick).toHaveBeenCalledWith("a");
    expect(onAnchorDismiss).toHaveBeenCalledWith("a");
    expect(screen.queryByTestId("interlace-anchor")).toBeNull();
  });

  it.each([
    ["right", "translateX(-25%) scale(0.5)"],
    ["left", "translateX(25%) scale(0.5)"],
  ] as const)(
    "docked %s, it shrinks the video into the other half and restores it",
    (dock, transform) => {
      const video = document.createElement("video");
      video.style.transform = "none";
      const adapter = { getVideoElement: () => video } as never;
      const { rerender } = render(
        <OverlayLayer
          renderState={state(["a"])}
          items={[makeItem("a", dock)]}
          adapter={adapter}
        />,
      );
      expect(screen.getByTestId("interlace-anchor")).toHaveAttribute(
        "data-dock",
        dock,
      );
      expect(video.style.transform).toBe(transform);

      rerender(
        <OverlayLayer
          renderState={state([])}
          items={[makeItem("a", dock)]}
          adapter={adapter}
        />,
      );
      expect(video.style.transform).toBe("none");
    },
  );

  it("keeps the split while side-docked content opened from the anchor shows", () => {
    const video = document.createElement("video");
    video.style.transform = "none";
    const adapter = { getVideoElement: () => video } as never;
    const items = [makeItem("a", "left")];
    const { rerender } = render(
      <OverlayLayer
        renderState={state(["a"])}
        items={items}
        adapter={adapter}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Title a — Open" }));
    rerender(
      <OverlayLayer
        renderState={state(["a"])}
        items={items}
        adapter={adapter}
        openContentId="a"
      />,
    );
    expect(screen.queryByTestId("interlace-anchor")).toBeNull();
    expect(video.style.transform).toBe("translateX(25%) scale(0.5)");

    rerender(
      <OverlayLayer
        renderState={state(["a"])}
        items={items}
        adapter={adapter}
      />,
    );
    expect(video.style.transform).toBe("none");
  });

  it("leaves the video alone for a bottom dock", () => {
    const video = document.createElement("video");
    render(
      <OverlayLayer
        renderState={state(["a"])}
        items={[makeItem("a")]}
        adapter={{ getVideoElement: () => video } as never}
      />,
    );
    expect(video.style.transform).toBe("");
  });

  it.each(["close", "open"] as const)(
    "slides the anchor back out to its edge on %s",
    (how) => {
      allowMotion();
      render(
        <OverlayLayer
          renderState={state(["a"])}
          items={[makeItem("a", "right")]}
        />,
      );
      fireEvent.click(
        how === "close"
          ? screen.getByTestId("interlace-anchor-close")
          : screen.getByRole("button", { name: "Title a — Open" }),
      );
      expect(screen.queryByTestId("interlace-anchor")).toBeNull();
      const leaving = screen.getByTestId("interlace-anchor-leaving");
      expect(leaving).toHaveClass("interlace-dock-out--right");
      expect(leaving).toHaveAttribute("aria-hidden", "true");
      expect(leaving.style.pointerEvents).toBe("none");

      fireEvent.animationEnd(leaving, {
        animationName: "interlace-dock-out-right",
      });
      expect(screen.queryByTestId("interlace-anchor-leaving")).toBeNull();
    },
  );

  it("drops a leaving anchor even if its animation never ends", () => {
    vi.useFakeTimers();
    try {
      allowMotion();
      render(
        <OverlayLayer renderState={state(["a"])} items={[makeItem("a")]} />,
      );
      fireEvent.click(screen.getByTestId("interlace-anchor-close"));
      expect(screen.getByTestId("interlace-anchor-leaving")).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.queryByTestId("interlace-anchor-leaving")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("removes the anchor at once when the viewer prefers reduced motion", () => {
    render(<OverlayLayer renderState={state(["a"])} items={[makeItem("a")]} />);
    fireEvent.click(screen.getByTestId("interlace-anchor-close"));
    expect(screen.queryByTestId("interlace-anchor-leaving")).toBeNull();
  });
});
