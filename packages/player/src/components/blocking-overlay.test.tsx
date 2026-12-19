import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ContentInstance,
  type ContentRecord,
  type ContentState,
} from "@interlacejs/core";
import { BlockingOverlay } from "./blocking-overlay";
import type { ContentType } from "@interlacejs/core";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

interface DemoData {
  question: string;
}

function makeContentType() {
  const renderPlayback = vi.fn(
    (
      container: HTMLElement,
      data: DemoData,
      callbacks: { onComplete(score?: number): void },
    ) => {
      const question = document.createElement("p");
      question.className = "demo-question";
      question.textContent = data.question;
      container.appendChild(question);

      const button = document.createElement("button");
      button.className = "demo-answer";
      button.textContent = "Answer";
      button.addEventListener("click", () => callbacks.onComplete(100));
      container.appendChild(button);
    },
  );
  const unmountPlayback = vi.fn();
  const contentType: ContentType<DemoData> = {
    getId: () => "demo",
    getVersion: () => 1,
    getMaximumScore: () => 100,
    renderEditor: () => {},
    renderPlayback,
    unmountPlayback,
  };
  return { contentType, renderPlayback, unmountPlayback };
}

function makeContent(
  data: DemoData,
  contentType: ContentType<DemoData> = makeContentType().contentType,
): ContentInstance<DemoData> {
  const record: ContentRecord<DemoData> = {
    id: "blocking-1",
    title: "Pause and answer",
    contentTypeId: "demo",
    data,
    state: "open" as ContentState,
    hook: {
      type: "blocking",
      timestamp: 10,
      placement: { x: 10, y: 10, width: 20, height: 10 },
    },
  };
  return new ContentInstance(record, contentType);
}

function renderOverlay(data: DemoData = { question: "What is 2 + 2?" }) {
  const { contentType, renderPlayback, unmountPlayback } = makeContentType();
  const content = makeContent(data, contentType);
  const onContentComplete = vi.fn();
  const utils = render(
    <BlockingOverlay
      content={content}
      contentType={contentType}
      onContentComplete={onContentComplete}
    />,
  );
  const overlay = utils.container.querySelector(
    '[role="dialog"]',
  ) as HTMLElement;
  return {
    contentType,
    renderPlayback,
    unmountPlayback,
    content,
    onContentComplete,
    overlay,
    ...utils,
  };
}

describe("BlockingOverlay", () => {
  it("mounts the content type's playback into the overlay body", () => {
    const { renderPlayback, content } = renderOverlay();
    expect(screen.getByText("What is 2 + 2?")).toBeInTheDocument();
    expect(screen.getByText("Answer")).toBeInTheDocument();
    expect(renderPlayback).toHaveBeenCalledTimes(1);
    expect(renderPlayback).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      content.getData(),
      expect.objectContaining({ onComplete: expect.any(Function) }),
    );
  });

  it("content completion flows through onContentComplete with the score", () => {
    const { onContentComplete } = renderOverlay();
    fireEvent.click(screen.getByText("Answer"));
    expect(onContentComplete).toHaveBeenCalledTimes(1);
    expect(onContentComplete).toHaveBeenCalledWith(100);
  });

  it("unmount tears down the playback session with the same container element", async () => {
    const { renderPlayback, unmountPlayback, unmount } = renderOverlay();
    const mountedContainer = renderPlayback.mock.calls[0]?.[0] as HTMLElement;

    unmount();

    await waitFor(() => {
      expect(unmountPlayback).toHaveBeenCalled();
    });
    expect(unmountPlayback.mock.calls[0]?.[0]).toBe(mountedContainer);
  });

  it("render failures surface through the body without crashing", () => {
    const contentType: ContentType<DemoData> = {
      getId: () => "demo",
      getVersion: () => 1,
      getMaximumScore: () => 100,
      renderEditor: () => {},
      renderPlayback: () => {
        throw new Error("boom");
      },
    };
    const record: ContentRecord<DemoData> = {
      id: "blocking-1",
      title: "Pause and answer",
      contentTypeId: "demo",
      data: { question: "What is 2 + 2?" },
      state: "open" as ContentState,
      hook: {
        type: "blocking",
        timestamp: 10,
        placement: { x: 10, y: 10, width: 20, height: 10 },
      },
    };
    const content = new ContentInstance(record, contentType);

    render(<BlockingOverlay content={content} contentType={contentType} />);

    expect(screen.getByText(/boom/)).toBeInTheDocument();
  });

  it("the overlay is interactive for content inside pointer-events-none ancestors", () => {
    const { overlay } = renderOverlay();
    // The editor's preview modal mounts the player inside a
    // `pointerEvents: "none"` container; the overlay must re-enable
    // pointer events explicitly.
    expect(overlay.style.pointerEvents).toBe("auto");
  });

  it("does not render a dismiss control (blocking content cannot be dismissed)", () => {
    const { overlay } = renderOverlay();
    // No Close / Continue / Dismiss affordance: the only interactive
    // elements in the dialog are the content's own.
    expect(
      screen.queryByRole("button", { name: /close/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /continue/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /dismiss/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Answer" })).toBeInTheDocument();
    expect(overlay).not.toBeNull();
  });

  it("completing mode renders the completion surface with the score", () => {
    const { contentType } = makeContentType();
    const content = makeContent({ question: "What is 2 + 2?" }, contentType);
    const renderPlayback = vi.fn();
    const completingType: ContentType<DemoData> = {
      getId: () => "demo",
      getVersion: () => 1,
      getMaximumScore: () => 100,
      renderEditor: () => {},
      renderPlayback,
    };

    render(
      <BlockingOverlay
        content={content}
        contentType={completingType}
        completing
        completingScore={100}
      />,
    );

    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("Score: 100/100")).toBeInTheDocument();
    // The completion surface's only exit is Continue (not a dismiss).
    expect(
      screen.getByRole("button", { name: "Continue" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /close/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /dismiss/i }),
    ).not.toBeInTheDocument();
  });

  it("clicking Continue fires onContinue (the completion acknowledgement)", () => {
    const { contentType } = makeContentType();
    const content = makeContent({ question: "What is 2 + 2?" }, contentType);
    const onContinue = vi.fn();

    render(
      <BlockingOverlay
        content={content}
        contentType={contentType}
        completing
        completingScore={100}
        onContinue={onContinue}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("completing mode does not require (or mount) the content body", () => {
    const { contentType, renderPlayback } = makeContentType();
    const content = makeContent({ question: "What is 2 + 2?" }, contentType);

    render(
      <BlockingOverlay
        content={content}
        contentType={contentType}
        completing
        completingScore={100}
      />,
    );

    expect(renderPlayback).not.toHaveBeenCalled();
    expect(screen.queryByText("What is 2 + 2?")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Answer" }),
    ).not.toBeInTheDocument();
  });
});

describe("BlockingOverlay skip control", () => {
  const withHook = (allowSkip?: boolean) => {
    const { contentType } = makeContentType();
    const content = makeContent({ question: "Q?" }, contentType);
    const hook = content.getHook();
    if (allowSkip !== undefined && hook.type === "blocking") {
      hook.allowSkip = allowSkip;
    }
    return { content, contentType };
  };

  it("hides Skip for blocking content by default", () => {
    const { content, contentType } = withHook();
    render(<BlockingOverlay content={content} contentType={contentType} />);
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  });

  it("offers Skip for blocking content that allows it", () => {
    const onSkip = vi.fn();
    const { content, contentType } = withHook(true);
    render(
      <BlockingOverlay
        content={content}
        contentType={contentType}
        onSkip={onSkip}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Skip" }));

    expect(onSkip).toHaveBeenCalledOnce();
    expect(content.getState()).toBe("skipped");
  });

  it("fades Skip out once the content is completed", () => {
    const { content, contentType } = withHook(true);
    const { rerender } = render(
      <BlockingOverlay content={content} contentType={contentType} />,
    );
    const skip = screen.getByTestId("blocking-overlay-skip");
    expect(skip.style.opacity).toBe("1");

    rerender(
      <BlockingOverlay
        content={content}
        contentType={contentType}
        completing
        completingScore={1}
      />,
    );
    expect(skip.style.opacity).toBe("0");
    expect(skip.style.visibility).toBe("hidden");
    expect(skip).toBeDisabled();
    expect(skip).toHaveAttribute("aria-hidden", "true");
  });

  it("covers the page when it has no dock (blocking content)", () => {
    const { content, contentType } = withHook(true);
    render(<BlockingOverlay content={content} contentType={contentType} />);
    expect(screen.getByTestId("blocking-overlay").style.position).toBe("fixed");
  });

  it("shows bottom-docked content as a card inside the player", () => {
    const { content, contentType } = withHook(true);
    render(
      <BlockingOverlay
        content={content}
        contentType={contentType}
        dock="bottom"
      />,
    );
    const overlay = screen.getByTestId("blocking-overlay");
    expect(overlay.style.position).toBe("absolute");
    expect(overlay).toHaveAttribute("data-dock", "bottom");
    const card = screen.getByTestId("blocking-overlay-card");
    expect(card.style.maxHeight).toBe("calc(100% - 32px)");
    expect(card.style.width).not.toBe("50%");
  });

  it.each(["left", "right"] as const)(
    "shows %s-docked content in that half, beside the video",
    (dock) => {
      const { content, contentType } = withHook(true);
      render(
        <BlockingOverlay
          content={content}
          contentType={contentType}
          dock={dock}
        />,
      );
      const overlay = screen.getByTestId("blocking-overlay");
      expect(overlay.style.position).toBe("absolute");
      // The other half (the paused video) is not dimmed.
      expect(overlay.style.backgroundColor).toBe("transparent");
      const card = screen.getByTestId("blocking-overlay-card");
      expect(card.style.width).toBe("50%");
      expect(card.style[dock]).toBe("0px");
      expect(card).toHaveClass(`interlace-dock--${dock}`);
    },
  );

  it("uses a quiet Skip, not a red one", () => {
    const { content, contentType } = withHook(true);
    render(<BlockingOverlay content={content} contentType={contentType} />);
    const skip = screen.getByTestId("blocking-overlay-skip");
    expect(skip.style.backgroundColor).toBe("transparent");
  });

  describe("motion", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.stubGlobal(
        "matchMedia",
        (query: string) =>
          ({ matches: query.includes("no-preference") }) as MediaQueryList,
      );
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    it("fades and lifts a bottom-docked card in", () => {
      const { content, contentType } = withHook(true);
      render(
        <BlockingOverlay
          content={content}
          contentType={contentType}
          dock="bottom"
        />,
      );
      expect(screen.getByTestId("blocking-overlay")).toHaveClass(
        "interlace-fade-in",
      );
      expect(screen.getByTestId("blocking-overlay-card")).toHaveClass(
        "interlace-card-in",
      );
    });

    it("plays the exit before Skip resumes the video", () => {
      const onSkip = vi.fn();
      const { content, contentType } = withHook(true);
      render(
        <BlockingOverlay
          content={content}
          contentType={contentType}
          dock="left"
          onSkip={onSkip}
        />,
      );
      fireEvent.click(screen.getByTestId("blocking-overlay-skip"));
      expect(onSkip).not.toHaveBeenCalled();
      expect(screen.getByTestId("blocking-overlay-card")).toHaveClass(
        "interlace-dock-out--left",
      );
      expect(screen.getByTestId("blocking-overlay").style.pointerEvents).toBe(
        "none",
      );
      // A second click while leaving does nothing.
      fireEvent.click(screen.getByTestId("blocking-overlay-skip"));
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(onSkip).toHaveBeenCalledTimes(1);
    });

    it("plays the exit before Continue", () => {
      const onContinue = vi.fn();
      const { content, contentType } = withHook(true);
      render(
        <BlockingOverlay
          content={content}
          contentType={contentType}
          dock="bottom"
          completing
          completingScore={1}
          onContinue={onContinue}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Continue" }));
      expect(onContinue).not.toHaveBeenCalled();
      expect(screen.getByTestId("blocking-overlay-card")).toHaveClass(
        "interlace-card-out",
      );
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(onContinue).toHaveBeenCalledTimes(1);
    });
  });

  describe("auto-continue", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("counts down from 5 and continues by itself", () => {
      const onContinue = vi.fn();
      const { content, contentType } = withHook(true);
      render(
        <BlockingOverlay
          content={content}
          contentType={contentType}
          completing
          completingScore={1}
          onContinue={onContinue}
        />,
      );
      expect(screen.getByTestId("blocking-overlay-countdown").textContent).toBe(
        "(5)",
      );
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.getByTestId("blocking-overlay-countdown").textContent).toBe(
        "(3)",
      );
      expect(onContinue).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(onContinue).toHaveBeenCalledTimes(1);
    });

    it("continues once when clicked during the countdown", () => {
      const onContinue = vi.fn();
      const { content, contentType } = withHook(true);
      const { unmount } = render(
        <BlockingOverlay
          content={content}
          contentType={contentType}
          completing
          onContinue={onContinue}
        />,
      );
      fireEvent.click(screen.getByTestId("blocking-overlay-continue"));
      expect(onContinue).toHaveBeenCalledTimes(1);
      // The parent unmounts the overlay on Continue; no second call.
      unmount();
      act(() => {
        vi.advanceTimersByTime(6000);
      });
      expect(onContinue).toHaveBeenCalledTimes(1);
    });

    it("can be turned off", () => {
      const onContinue = vi.fn();
      const { content, contentType } = withHook(true);
      render(
        <BlockingOverlay
          content={content}
          contentType={contentType}
          completing
          onContinue={onContinue}
          autoContinueSeconds={0}
        />,
      );
      expect(screen.queryByTestId("blocking-overlay-countdown")).toBeNull();
      act(() => {
        vi.advanceTimersByTime(10000);
      });
      expect(onContinue).not.toHaveBeenCalled();
    });
  });

  it("uses the content type's Skip label and tells the content it may skip", () => {
    const { content, contentType } = withHook(true);
    const renderPlayback = vi.fn();
    render(
      <BlockingOverlay
        content={content}
        contentType={{
          ...contentType,
          renderPlayback,
          getSkipLabel: () => "Skip quiz",
        }}
      />,
    );
    expect(screen.getByTestId("blocking-overlay-skip").textContent).toBe(
      "Skip quiz",
    );
    expect(renderPlayback.mock.calls[0]![2]).toMatchObject({ allowSkip: true });
  });
});
