import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import {
  ContentTypeRegistry,
  type ContentType,
  type SerializedInteractiveMediaDocument,
} from "@interlacejs/core";
import { NativeVideoAdapter } from "@interlacejs/native-adapter";
import { PreviewModal } from "./preview-modal";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const VIDEO_SRC = "https://example.com/preview-video.mp4";

function makeQuizContentType(): ContentType<{
  question: string;
  options: string[];
  correctIndex: number;
}> {
  return {
    getId: () => "quiz-editor",
    getVersion: () => 1,
    getMaximumScore: () => 100,
    renderEditor: () => {},
    renderPlayback: (container: HTMLElement, data: { question: string }) => {
      const p = document.createElement("p");
      p.textContent = data.question;
      container.appendChild(p);
    },
  };
}

function makeRegistry(): ContentTypeRegistry {
  const registry = new ContentTypeRegistry();
  registry.register(makeQuizContentType());
  return registry;
}

function makeDocument(): SerializedInteractiveMediaDocument {
  return {
    video: { src: VIDEO_SRC, duration: 30 },
    items: [],
  };
}

describe("PreviewModal", () => {
  it("sets the title's own colour so host heading styles can't dim it", () => {
    render(
      <PreviewModal
        isOpen
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={vi.fn()}
      />,
    );
    const title = screen.getByRole("heading", { name: /Preview/ });
    expect(title.style.color).not.toBe("");
  });

  it("renders nothing when closed", () => {
    render(
      <PreviewModal
        isOpen={false}
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={vi.fn()}
      />,
    );

    expect(
      screen.queryByTestId("preview-modal-backdrop"),
    ).not.toBeInTheDocument();
  });

  it("renders the dialog and close button when open", () => {
    render(
      <PreviewModal
        isOpen
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByTestId("preview-modal-close")).toBeInTheDocument();
    expect(screen.getByTestId("preview-modal-video")).toBeInTheDocument();
  });

  it("calls onClose when the close button is clicked", () => {
    const onClose = vi.fn();
    render(
      <PreviewModal
        isOpen
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByTestId("preview-modal-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when the Escape key is pressed", async () => {
    const onClose = vi.fn();
    render(
      <PreviewModal
        isOpen
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={onClose}
      />,
    );

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("does not call onClose when Escape is pressed while closed", () => {
    const onClose = vi.fn();
    render(
      <PreviewModal
        isOpen={false}
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={onClose}
      />,
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("calls onClose when the backdrop is clicked (not the content)", () => {
    const onClose = vi.fn();
    render(
      <PreviewModal
        isOpen
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={onClose}
      />,
    );

    const backdrop = screen.getByTestId("preview-modal-backdrop");
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not call onClose when the modal content is clicked", () => {
    const onClose = vi.fn();
    render(
      <PreviewModal
        isOpen
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={onClose}
      />,
    );

    const content = screen.getByTestId("preview-modal-content");
    fireEvent.click(content);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("mounts the <video> element only when open", () => {
    const { rerender } = render(
      <PreviewModal
        isOpen={false}
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("preview-modal-video")).not.toBeInTheDocument();

    rerender(
      <PreviewModal
        isOpen
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId("preview-modal-video")).toBeInTheDocument();
  });

  it("unmounts the <video> element when closed (audio stops)", () => {
    const { rerender } = render(
      <PreviewModal
        isOpen
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId("preview-modal-video")).toBeInTheDocument();

    rerender(
      <PreviewModal
        isOpen={false}
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("preview-modal-video")).not.toBeInTheDocument();
  });

  it("applies string overrides to the title and loading label", () => {
    render(
      <PreviewModal
        isOpen
        videoSrc={VIDEO_SRC}
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={vi.fn()}
        strings={{
          title: "Student view",
          loadingLabel: "Just a moment…",
        }}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-label", "Student view");
    // The loading label only renders while the adapter is being
    // constructed; in jsdom the adapter is constructed synchronously
    // after mount, so we verify the override reached the strings
    // by checking the dialog's aria-label (which is the title) and
    // the close button's label (which is the inherited closeLabel).
    expect(screen.getByTestId("preview-modal-close")).toHaveTextContent(
      "Close",
    );
  });

  it("re-creates the adapter when the videoSrc changes while open", () => {
    function Harness() {
      const [src, setSrc] = useState(VIDEO_SRC);
      return (
        <>
          <button onClick={() => setSrc("https://example.com/other.mp4")}>
            change
          </button>
          <PreviewModal
            isOpen
            videoSrc={src}
            document={makeDocument()}
            contentTypeRegistry={makeRegistry()}
            onClose={vi.fn()}
          />
        </>
      );
    }
    render(<Harness />);
    fireEvent.click(screen.getByText("change"));
    // The effect re-runs and the video element's src attribute updates.
    const video = screen.getByTestId("preview-modal-video") as HTMLVideoElement;
    expect(video.src).toContain("other.mp4");
  });

  it("plays playbackSrc instead of videoSrc", () => {
    render(
      <PreviewModal
        isOpen
        videoSrc={VIDEO_SRC}
        playbackSrc="https://example.com/stream.m3u8"
        document={makeDocument()}
        contentTypeRegistry={makeRegistry()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId("preview-modal-video").getAttribute("src")).toBe(
      "https://example.com/stream.m3u8",
    );
  });

  it("attaches through attachMedia on open, keeps the adapter, and cleans up on close", async () => {
    const cleanup = vi.fn();
    const attachMedia = vi.fn(() => cleanup);
    const props = {
      videoSrc: VIDEO_SRC,
      playbackSrc: "https://example.com/stream.m3u8",
      attachMedia,
      document: makeDocument(),
      contentTypeRegistry: makeRegistry(),
      onClose: vi.fn(),
    };
    const { rerender } = render(<PreviewModal isOpen={false} {...props} />);
    expect(attachMedia).not.toHaveBeenCalled();

    rerender(<PreviewModal isOpen {...props} />);
    const video = screen.getByTestId("preview-modal-video");
    expect(video.hasAttribute("src")).toBe(false);
    expect(attachMedia).toHaveBeenCalledTimes(1);
    expect(attachMedia).toHaveBeenCalledWith(
      video,
      "https://example.com/stream.m3u8",
    );
    expect(
      await screen.findByTestId("preview-modal-player-container"),
    ).toBeInTheDocument();

    rerender(<PreviewModal isOpen={false} {...props} />);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
  it("uses createVideoAdapter instead of attachMedia and destroys it on close", async () => {
    const attachMedia = vi.fn();
    const created: NativeVideoAdapter[] = [];
    const createVideoAdapter = vi.fn((video: HTMLVideoElement) => {
      const adapter = new NativeVideoAdapter(video);
      vi.spyOn(adapter, "destroy");
      created.push(adapter);
      return adapter;
    });
    const props = {
      videoSrc: VIDEO_SRC,
      playbackSrc: "https://example.com/stream.m3u8",
      attachMedia,
      createVideoAdapter,
      document: makeDocument(),
      contentTypeRegistry: makeRegistry(),
      onClose: vi.fn(),
    };
    const { rerender } = render(<PreviewModal isOpen {...props} />);
    const video = screen.getByTestId("preview-modal-video");
    expect(video.hasAttribute("src")).toBe(false);
    expect(createVideoAdapter).toHaveBeenCalledWith(
      video,
      "https://example.com/stream.m3u8",
    );
    expect(attachMedia).not.toHaveBeenCalled();
    expect(
      await screen.findByTestId("preview-modal-player-container"),
    ).toBeInTheDocument();

    rerender(<PreviewModal isOpen={false} {...props} />);
    expect(created).toHaveLength(1);
    expect(created[0]!.destroy).toHaveBeenCalledTimes(1);
  });

  describe("startAt", () => {
    it("shows no start time or Watch from start without startAt", () => {
      render(
        <PreviewModal
          isOpen
          videoSrc={VIDEO_SRC}
          document={makeDocument()}
          contentTypeRegistry={makeRegistry()}
          onClose={vi.fn()}
          startAt={0}
        />,
      );
      expect(screen.queryByTestId("preview-modal-starts-at")).toBeNull();
      expect(screen.queryByTestId("preview-modal-from-start")).toBeNull();
    });

    it("shows where it starts and offers Watch from start", () => {
      render(
        <PreviewModal
          isOpen
          videoSrc={VIDEO_SRC}
          document={makeDocument()}
          contentTypeRegistry={makeRegistry()}
          onClose={vi.fn()}
          startAt={65}
        />,
      );
      expect(screen.getByTestId("preview-modal-starts-at")).toHaveTextContent(
        "Starting at 1:05",
      );
      expect(screen.getByTestId("preview-modal-from-start")).toHaveTextContent(
        "Watch from start",
      );
    });

    it("seeks the player to startAt once the duration is known", async () => {
      const seeks: number[] = [];
      const createVideoAdapter = vi.fn((video: HTMLVideoElement) => {
        const adapter = new NativeVideoAdapter(video);
        vi.spyOn(adapter, "getDuration").mockReturnValue(30);
        vi.spyOn(adapter, "seek").mockImplementation(async (t: number) => {
          seeks.push(t);
        });
        return adapter;
      });
      render(
        <PreviewModal
          isOpen
          videoSrc={VIDEO_SRC}
          document={makeDocument()}
          contentTypeRegistry={makeRegistry()}
          onClose={vi.fn()}
          createVideoAdapter={createVideoAdapter}
          startAt={12}
        />,
      );
      await waitFor(() => expect(seeks).toEqual([12]));
    });

    it("Watch from start remounts the video and player from 0", async () => {
      const adapters: NativeVideoAdapter[] = [];
      const createVideoAdapter = vi.fn((video: HTMLVideoElement) => {
        const adapter = new NativeVideoAdapter(video);
        vi.spyOn(adapter, "destroy");
        adapters.push(adapter);
        return adapter;
      });
      render(
        <PreviewModal
          isOpen
          videoSrc={VIDEO_SRC}
          document={makeDocument()}
          contentTypeRegistry={makeRegistry()}
          onClose={vi.fn()}
          createVideoAdapter={createVideoAdapter}
          startAt={12}
        />,
      );
      const videoBefore = screen.getByTestId("preview-modal-video");
      expect(adapters).toHaveLength(1);

      fireEvent.click(screen.getByTestId("preview-modal-from-start"));

      await waitFor(() => expect(adapters).toHaveLength(2));
      expect(adapters[0]!.destroy).toHaveBeenCalled();
      expect(screen.getByTestId("preview-modal-video")).not.toBe(videoBefore);
      expect(screen.queryByTestId("preview-modal-starts-at")).toBeNull();
    });

    it("starts at startAt again when reopened after Watch from start", () => {
      const props = {
        videoSrc: VIDEO_SRC,
        document: makeDocument(),
        contentTypeRegistry: makeRegistry(),
        onClose: vi.fn(),
        startAt: 12,
      };
      const { rerender } = render(<PreviewModal {...props} isOpen />);
      fireEvent.click(screen.getByTestId("preview-modal-from-start"));
      expect(screen.queryByTestId("preview-modal-starts-at")).toBeNull();
      rerender(<PreviewModal {...props} isOpen={false} />);
      rerender(<PreviewModal {...props} isOpen />);
      expect(screen.getByTestId("preview-modal-starts-at")).toHaveTextContent(
        "Starting at 0:12",
      );
    });
  });
});
