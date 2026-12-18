import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRef, useState } from "react";
import {
  ContentTypeRegistry,
  type ContentType,
  type SerializedInteractiveMediaDocument,
  type Strings as CoreStrings,
} from "@interlacejs/core";
import { NativeVideoAdapter } from "@interlacejs/native-adapter";
import {
  DEFAULT_EDITOR_STRINGS,
  InterlaceEditor,
  type InterlaceEditorHandle,
} from "./interlace-editor";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const VIDEO_SRC = "https://example.com/video.mp4";
const VIDEO_DURATION = 60;

function makeQuizContentType(): ContentType<{
  question: string;
  options: string[];
  correctIndex: number;
}> {
  return {
    getId: () => "quiz-editor",
    getVersion: () => 1,
    getMaximumScore: () => 100,
    renderEditor: (container: HTMLElement, data: { question: string }) => {
      container.textContent = data.question;
    },
    renderPlayback: () => {},
  };
}

function makeRegistry(): ContentTypeRegistry {
  const registry = new ContentTypeRegistry();
  registry.register(makeQuizContentType());
  return registry;
}

/**
 * Builds a tracked quiz content type whose editor renders a single text
 * input bound to `data.question`. Used to assert the slot's
 * render/update lifecycle from inside InterlaceEditor without depending
 * on QuizEditor's DOM.
 */
function makeTrackedQuizType() {
  const renderForm = (
    container: HTMLElement,
    data: unknown,
    onChange: (next: unknown) => void,
  ) => {
    const input = document.createElement("input");
    input.type = "text";
    input.className = "quiz-question";
    input.value = (data as { question: string }).question ?? "";
    input.addEventListener("input", () => {
      onChange({ ...(data as object), question: input.value });
    });
    container.appendChild(input);
  };

  const renderEditor = vi.fn(
    (
      container: HTMLElement,
      data: unknown,
      onChange: (next: unknown) => void,
    ) => {
      renderForm(container, data, onChange);
    },
  );
  const updateEditor = vi.fn(
    (
      container: HTMLElement,
      data: unknown,
      onChange: (next: unknown) => void,
    ) => {
      container.innerHTML = "";
      renderForm(container, data, onChange);
    },
  );
  const unmount = vi.fn();

  const contentType = {
    getId: () => "quiz-editor",
    getVersion: () => 1,
    getMaximumScore: () => 100,
    renderEditor,
    updateEditor,
    unmount,
    renderPlayback: () => {},
  };

  return { contentType, renderEditor, updateEditor, unmount };
}

function makeDocument(
  overrides: Partial<SerializedInteractiveMediaDocument> = {},
): SerializedInteractiveMediaDocument {
  return {
    video: { src: VIDEO_SRC, duration: VIDEO_DURATION },
    items: [],
    ...overrides,
  };
}

function makePopulatedDocument(): SerializedInteractiveMediaDocument {
  return {
    video: { src: VIDEO_SRC, duration: VIDEO_DURATION },
    items: [
      {
        id: "c1",
        title: "Quiz 1",
        hook: {
          type: "blocking",
          timestamp: 10,
          placement: { x: 30, y: 40, width: 20, height: 20 },
        },
        content: {
          contentTypeId: "quiz-editor",
          version: 1,
          data: { question: "Q1", options: ["a", "b"], correctIndex: 0 },
        },
      },
    ],
  };
}

/** Renames the `index`-th interaction from its row heading (pen button). */
function renameInteraction(title: string, index = 0) {
  fireEvent.click(screen.getAllByTestId(/^interaction-.+-rename$/)[index]!);
  const input = screen.getByTestId(/^interaction-.+-title-input$/);
  fireEvent.change(input, { target: { value: title } });
  fireEvent.keyDown(input, { key: "Enter" });
}

/** Types a mm:ss time into an inspector time input and commits it. */
function commitTime(testId: string, text: string) {
  const input = screen.getByTestId(testId);
  fireEvent.change(input, { target: { value: text } });
  fireEvent.blur(input);
}

describe("InterlaceEditor", () => {
  it("shows the video source step first when no document is provided", () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByTestId("video-source-input-empty")).toBeInTheDocument();
    // No authoring surface until a video is selected.
    expect(
      screen.queryByTestId("interlace-editor-video"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("interlace-editor-save"),
    ).not.toBeInTheDocument();
  });

  it("awaits the upload promise and transitions to the authoring surface", async () => {
    let resolveUpload: ((url: string) => void) | undefined;
    const onUpload = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveUpload = resolve;
        }),
    );
    const onSave = vi.fn();

    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        onUpload={onUpload}
        onSave={onSave}
      />,
    );

    const fileInput = screen.getByTestId(
      "video-source-input-file",
    ) as HTMLInputElement;
    Object.defineProperty(fileInput, "files", {
      value: [
        new File([new Blob(["x"])], "lecture.mp4", { type: "video/mp4" }),
      ],
      configurable: true,
    });
    fireEvent.change(fileInput);

    // Authoring surface is not visible until the upload resolves.
    expect(container.querySelector(".interlace-editor-video")).toBeNull();

    resolveUpload?.("https://cdn.example.com/lecture.mp4");

    await waitFor(() => {
      expect(screen.getByTestId("interlace-editor-video")).toBeInTheDocument();
    });
    expect(screen.getByTestId("interlace-editor-save")).toBeInTheDocument();
  });

  it("transitions to the authoring surface when a URL is applied", async () => {
    const onSave = vi.fn();

    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    const urlInput = screen.getByTestId(
      "video-source-input-url",
    ) as HTMLInputElement;
    fireEvent.change(urlInput, { target: { value: VIDEO_SRC } });
    fireEvent.click(screen.getByTestId("video-source-input-apply"));

    await waitFor(() => {
      expect(screen.getByTestId("interlace-editor-video")).toBeInTheDocument();
    });
  });

  it("skips the source step when a document is provided with a video source", () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    expect(
      screen.queryByTestId("video-source-input-empty"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("interlace-editor-video")).toBeInTheDocument();
  });

  it("composes the placement editor (selected): overlay inside the video frame, inputs below the toolbar", async () => {
    // Pin Gate 3 Material #2: the positioning context for the placement
    // overlay wraps exactly the video, and the toolbar sits below it.
    // Without this, an in-flow toolbar inside the frame would offset
    // every rectangle by the toolbar's height.
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByTestId("timeline-keyframe"));

    const frame = await screen.findByTestId("interlace-editor-video");
    expect(
      frame.querySelector('[data-testid="interlace-editor-preview-video"]'),
    ).not.toBeNull();
    expect(
      frame.querySelector('[data-testid="placement-editor"]'),
    ).not.toBeNull();
    expect(screen.queryByTestId("placement-editor-inputs")).not.toBeNull();
  });

  it("composes the placement editor (no selection): overlay and inputs absent", () => {
    // Companion to the test above: an empty document has no selected
    // item, so the overlay and the inputs must both be absent.
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    const frame = screen.getByTestId("interlace-editor-video");
    expect(
      frame.querySelector('[data-testid="interlace-editor-preview-video"]'),
    ).not.toBeNull();
    expect(frame.querySelector('[data-testid="placement-editor"]')).toBeNull();
    expect(screen.queryByTestId("placement-editor-inputs")).toBeNull();
  });

  it("renders the replace-video button and re-opens the source step on click", async () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId("interlace-editor-replace-video"));

    expect(
      await screen.findByTestId("video-source-input-current-src"),
    ).toBeInTheDocument();
  });

  it("emits the serialized document via onSave with src and duration", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    const urlInput = screen.getByTestId(
      "video-source-input-url",
    ) as HTMLInputElement;
    fireEvent.change(urlInput, { target: { value: VIDEO_SRC } });
    fireEvent.click(screen.getByTestId("video-source-input-apply"));

    await waitFor(() => {
      expect(screen.getByTestId("interlace-editor-save")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("interlace-editor-save"));

    expect(onSave).toHaveBeenCalledTimes(1);
    const doc = onSave.mock.calls[0]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    expect(doc?.video?.src).toBe(VIDEO_SRC);
    // Duration is initially 0 until the preview video's loadedmetadata fires;
    // a real browser would fill it in.
    expect(typeof doc?.video?.duration).toBe("number");
  });

  it("does not include adapterType in the serialized document", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
        adapterType="mux"
      />,
    );

    const urlInput = screen.getByTestId(
      "video-source-input-url",
    ) as HTMLInputElement;
    fireEvent.change(urlInput, { target: { value: VIDEO_SRC } });
    fireEvent.click(screen.getByTestId("video-source-input-apply"));

    await waitFor(() => {
      expect(screen.getByTestId("interlace-editor-save")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("interlace-editor-save"));

    const doc = onSave.mock.calls[0]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    expect(doc).toBeDefined();
    // The schema intentionally does not carry adapterType.
    expect(Object.keys(doc?.video ?? {})).toEqual(["src", "duration"]);
  });

  it("loads an existing document's items into the timeline", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    await waitFor(() => {
      // The item appears both in the timeline and the preview anchor;
      // either is enough to confirm the load worked.
      expect(screen.getAllByText("Quiz 1").length).toBeGreaterThan(0);
    });
  });

  it("does not reload the document when the registry identity changes", async () => {
    const onSave = vi.fn();

    function Harness() {
      const [, force] = useState(0);
      const registry = new ContentTypeRegistry();
      registry.register(makeQuizContentType());
      return (
        <>
          <button onClick={() => force((n) => n + 1)}>force</button>
          <InterlaceEditor
            contentTypeRegistry={registry}
            document={makePopulatedDocument()}
            onUpload={vi.fn(async () => "x")}
            onSave={onSave}
          />
        </>
      );
    }

    render(<Harness />);

    await waitFor(() => {
      expect(screen.getAllByText("Quiz 1").length).toBeGreaterThan(0);
    });

    // Save the document to capture the current state.
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const beforeDocs = onSave.mock.calls.map(
      (call) => call[0] as SerializedInteractiveMediaDocument,
    );
    const beforeDoc = beforeDocs[beforeDocs.length - 1];
    const beforeItemCount = beforeDoc?.items.length;

    // Force a re-render with a fresh registry identity.
    fireEvent.click(screen.getByText("force"));

    // The items should still be there.
    await waitFor(() => {
      expect(screen.getAllByText("Quiz 1").length).toBeGreaterThan(0);
    });
    expect(beforeItemCount).toBeGreaterThan(0);
  });

  it("opens the preview modal when the Preview button is clicked", async () => {
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    // Opening the preview modal pauses the authoring video; jsdom's
    // pause is "not implemented" and would log noise, so stub it.
    const authoringVideo = (await screen.findByTestId(
      "interlace-editor-preview-video",
    )) as HTMLVideoElement;
    authoringVideo.pause = vi.fn();

    // The modal is not open yet.
    expect(
      screen.queryByTestId("preview-modal-backdrop"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("interlace-editor-open-preview"));

    // The PreviewModal's dialog is visible.
    expect(
      await screen.findByTestId("preview-modal-backdrop"),
    ).toBeInTheDocument();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();

    // Closing the modal removes the dialog.
    fireEvent.click(screen.getByTestId("preview-modal-close"));
    await waitFor(() => {
      expect(
        screen.queryByTestId("preview-modal-backdrop"),
      ).not.toBeInTheDocument();
    });
  });

  it("pauses the authoring video when the preview modal opens", async () => {
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    const video = await waitFor(() => {
      const v = container.querySelector(
        '[data-testid="interlace-editor-preview-video"]',
      ) as HTMLVideoElement | null;
      if (!v) throw new Error("expected preview video");
      return v;
    });
    // jsdom does not implement play/pause natively; stub them.
    const pauseSpy = vi.fn();
    Object.defineProperty(video, "pause", {
      configurable: true,
      value: pauseSpy,
    });

    fireEvent.click(screen.getByTestId("interlace-editor-open-preview"));

    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("memoizes the preview document so parent re-renders do not restart the player controller", async () => {
    // The PreviewModal is wired to the player's `useInteractiveMedia`
    // hook, which restarts the controller when its `document` dep
    // changes. The document is memoized in InterlaceEditor on the
    // specific state slices that affect it; a parent re-render that
    // does not change those slices must not produce a new document
    // identity.
    function Harness() {
      const [, force] = useState(0);
      return (
        <>
          <button onClick={() => force((n) => n + 1)} data-testid="force">
            force
          </button>
          <InterlaceEditor
            contentTypeRegistry={makeRegistry()}
            document={makePopulatedDocument()}
            onUpload={vi.fn(async () => "x")}
            onSave={vi.fn()}
          />
        </>
      );
    }
    render(<Harness />);

    // Opening the preview modal pauses the authoring video; jsdom's
    // pause is "not implemented" and would log noise, so stub it.
    const authoringVideo = (await screen.findByTestId(
      "interlace-editor-preview-video",
    )) as HTMLVideoElement;
    authoringVideo.pause = vi.fn();

    fireEvent.click(screen.getByTestId("interlace-editor-open-preview"));
    await screen.findByTestId("preview-modal-backdrop");

    // The modal's adapter is created after mount. Capture its parent
    // (the wrapper div that the adapter replaces the container with)
    // as a stable reference.
    const playerContainer = await screen.findByTestId(
      "preview-modal-player-container",
    );
    const adapterWrapperBefore = playerContainer.parentElement;

    // Force a parent re-render that does NOT change the document
    // content (no item added, no video replaced, no field edited).
    fireEvent.click(screen.getByTestId("force"));

    // The player container should still be present and its parent
    // (the adapter's wrapper div) should be the same DOM node. If the
    // adapter were destroyed and recreated, the wrapper would be a
    // new node.
    const playerContainerAfter = screen.getByTestId(
      "preview-modal-player-container",
    );
    expect(playerContainerAfter).toBe(playerContainer);
    expect(playerContainerAfter.parentElement).toBe(adapterWrapperBefore);
  });

  it("applies string overrides to the surface headings and save button", () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
        strings={{
          previewTitle: "Authoring surface",
          saveLabel: "Publish",
          timelineHeading: "My hooks",
          hookHeading: "Selected hook",
          noItemSelectedLabel: "Pick something.",
        }}
      />,
    );

    // previewTitle is deprecated (the header shows the save status).
    expect(screen.queryByText("Authoring surface")).toBeNull();
    expect(screen.getByTestId("interlace-editor-save")).toHaveTextContent(
      "Publish",
    );
    expect(screen.getByText("My hooks")).toBeInTheDocument();
    expect(screen.getByText("Pick something.")).toBeInTheDocument();
  });

  it("surfaces load validation errors via onError", () => {
    const onError = vi.fn();
    // An invalid document: items must be an array.
    const invalidDoc = {
      video: { src: VIDEO_SRC, duration: VIDEO_DURATION },
      items:
        "not-an-array" as unknown as SerializedInteractiveMediaDocument["items"],
    };

    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={invalidDoc}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
        onError={onError}
      />,
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]?.[0]).toBeInstanceOf(Error);
  });

  it("surfaces deserialize warnings via onError (skipped items are persisted)", () => {
    const onError = vi.fn();
    // Register a registry that only knows "quiz-editor"; the document
    // also references "poll", which `deserialize` will skip with a
    // warning. The host must be told or the silent Save will persist a
    // pruned document.
    const doc: SerializedInteractiveMediaDocument = {
      video: { src: VIDEO_SRC, duration: VIDEO_DURATION },
      items: [
        {
          id: "c1",
          title: "Quiz 1",
          hook: {
            type: "blocking",
            timestamp: 10,
            placement: { x: 30, y: 30, width: 20, height: 20 },
          },
          content: {
            contentTypeId: "quiz-editor",
            version: 1,
            data: { question: "Q1", options: ["a", "b"], correctIndex: 0 },
          },
        },
        {
          id: "c2",
          title: "Unknown poll",
          hook: {
            type: "non-blocking",
            start: 20,
            end: 40,
            placement: { x: 50, y: 50, width: 20, height: 20 },
            revealBehavior: "click",
          },
          content: {
            contentTypeId: "poll",
            version: 1,
            data: {},
          },
        },
      ],
    };

    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={doc}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
        onError={onError}
      />,
    );

    const warningCalls = onError.mock.calls.filter((call) => {
      const arg = call[0] as Error;
      return (
        arg instanceof Error && /unrecognized content type/.test(arg.message)
      );
    });
    expect(warningCalls.length).toBeGreaterThan(0);
  });

  it("end-to-end: add blocking hook at playhead → pick type → rename → save emits a serialized doc with edits", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    // Add a blocking hook (lands at the current playhead — 0s here).
    // It starts PENDING (no content type, no title): its row in the
    // interactions list is expanded with the picker, and the content
    // editor is hidden.
    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    expect(
      (await screen.findAllByText("Untitled interaction")).length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId("inspector-panel")).toBeInTheDocument();
    expect(screen.queryByTestId("content-type-editor")).toBeNull();

    // Pick the content type in Hook details — this materializes the
    // pending hook into the store.
    fireEvent.click(await screen.findByRole("radio", { name: "quiz-editor" }));

    // The inline content editor appears once the hook has a type.
    await waitFor(() => {
      expect(screen.getByTestId("content-type-editor")).toBeInTheDocument();
    });

    // Choosing the type gives the untitled interaction a default title:
    // the type's name (here its id) and its time.
    expect(screen.getByTestId(/^interaction-.+-title$/)).toHaveTextContent(
      "quiz-editor 0:00",
    );
    // The embedded inspector has no title input; rename from the row.
    expect(screen.queryByTestId("inspector-panel-title")).toBeNull();
    renameInteraction("Renamed");

    await waitFor(() => {
      expect(screen.getAllByText("Renamed").length).toBeGreaterThan(0);
    });

    // Save and assert the serialized doc carries the new title and the
    // playhead timestamp.
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    expect(onSave).toHaveBeenCalled();
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    expect(last?.items?.[0]?.title).toBe("Renamed");
    expect(last?.video?.src).toBe(VIDEO_SRC);
    expect((last?.items?.[0]?.hook as { timestamp?: number }).timestamp).toBe(
      0,
    );
  });

  it("saves a blocking hook's skip setting, hidden for non-blocking hooks", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );
    const lastHook = () =>
      (onSave.mock.calls.at(-1)?.[0] as SerializedInteractiveMediaDocument)
        .items[0]?.hook;

    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    // Choosing the type also names it, so Save is not blocked.
    fireEvent.click(await screen.findByRole("radio", { name: "quiz-editor" }));

    // New hooks are blocking and not skippable.
    const deny = screen.getByTestId("inspector-panel-skip-deny");
    expect(deny).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("inspector-panel-skip-hint")).toHaveTextContent(
      "Students must complete this before the video continues.",
    );
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    expect(lastHook()).not.toHaveProperty("allowSkip");

    fireEvent.click(screen.getByTestId("inspector-panel-skip-allow"));
    expect(screen.getByTestId("inspector-panel-skip-allow")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    expect(lastHook()).toMatchObject({ type: "blocking", allowSkip: true });

    // Non-blocking hooks can always be skipped, so the setting goes away.
    fireEvent.click(screen.getByTestId("inspector-panel-type-non-blocking"));
    expect(screen.queryByTestId("inspector-panel-skip-allow")).toBeNull();
  });

  it("blocks save while a pending hook has no content type", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    expect(
      (await screen.findAllByText("Untitled interaction")).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByTestId("interactions-panel-save-blocked")).toBeNull();

    // Save without picking a content type: the pending hook is
    // editor-local only, so Save is blocked: a banner lists what to fix.
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    expect(onSave).not.toHaveBeenCalled();
    expect(
      screen.getByTestId("interactions-panel-save-blocked"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("interactions-panel-save-blocked"),
    ).toHaveTextContent("Choose a content type");
    expect(
      screen.getByTestId("interactions-panel-save-blocked"),
    ).toHaveTextContent("Add a title");
    // The old separate issues list is gone.
    expect(screen.queryByTestId("interlace-editor-save-issues")).toBeNull();

    // Deleting the draft unblocks Save; the document has no items.
    fireEvent.click(screen.getByTestId("inspector-panel-delete"));
    expect(screen.queryByTestId("interactions-panel-save-blocked")).toBeNull();
    expect(screen.getByTestId("interactions-panel-empty")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    expect(onSave).toHaveBeenCalled();
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    expect(last?.items).toHaveLength(0);
  });

  it("keeps a pending hook across parent re-renders with an unstable onError", async () => {
    // Gate 5 Material #1: the load effect re-runs whenever the host's
    // inline `onError` changes identity. Neither effect branch may
    // destroy a pending draft on unrelated identity churn (the
    // document branch early-returns on an identity match; the
    // document-less branch clears only on an actual transition).
    // The document identity itself must stay stable — a new document
    // object per render is a documented reload, not churn.
    const doc = makeDocument();
    function Harness() {
      const [, force] = useState(0);
      return (
        <>
          <button onClick={() => force((n) => n + 1)} data-testid="force">
            force
          </button>
          {/* Inline onError: a new identity on every Harness render. */}
          <InterlaceEditor
            contentTypeRegistry={makeRegistry()}
            document={doc}
            onUpload={vi.fn(async () => "x")}
            onSave={vi.fn()}
            onError={(e) => e}
          />
        </>
      );
    }
    render(<Harness />);

    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    expect(
      (await screen.findAllByText("Untitled interaction")).length,
    ).toBeGreaterThan(0);

    // Unrelated parent re-renders (new onError identity per render):
    // the pending draft must survive.
    fireEvent.click(screen.getByTestId("force"));
    expect(
      (await screen.findAllByText("Untitled interaction")).length,
    ).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId("force"));
    expect(
      (await screen.findAllByText("Untitled interaction")).length,
    ).toBeGreaterThan(0);
  });

  it("deleting a pending hook removes it without touching the store", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    expect(
      (await screen.findAllByText("Untitled interaction")).length,
    ).toBeGreaterThan(0);

    // Delete the pending hook via Hook details.
    fireEvent.click(screen.getByTestId("inspector-panel-delete"));
    await waitFor(() => {
      expect(screen.queryAllByText("Untitled interaction")).toHaveLength(0);
    });

    // The store is untouched.
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    expect(last?.items).toHaveLength(0);
  });

  it("carries pending hook placement edits into the materialized item", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    expect(
      (await screen.findAllByText("Untitled interaction")).length,
    ).toBeGreaterThan(0);

    // Move the pending hook's placement via the manual inputs before
    // picking a content type.
    const x = screen.getByTestId(
      "placement-editor-input-x",
    ) as HTMLInputElement;
    fireEvent.change(x, { target: { value: "12" } });

    // Materialize (choosing the type names it, so Save is not blocked).
    fireEvent.click(await screen.findByRole("radio", { name: "quiz-editor" }));

    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    // Anchors have a fixed size: only the position is authored.
    expect(last?.items?.[0]?.hook?.placement).toEqual({
      x: 12,
      y: 50,
      width: 20,
      height: 20,
    });
  });

  it("manual time inputs clamp beyond the video duration (blocking timestamp)", async () => {
    // Gate 5 Material #2: manual inputs must not produce times outside
    // the video.
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    fireEvent.click(await screen.findByTestId("timeline-keyframe"));
    commitTime("inspector-panel-timestamp", "1:40");

    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    expect((last?.items?.[0]?.hook as { timestamp?: number }).timestamp).toBe(
      60,
    );
  });

  it("manual time inputs clamp beyond the video duration (non-blocking start)", async () => {
    const onSave = vi.fn();
    const nonBlockingDoc: SerializedInteractiveMediaDocument = {
      video: { src: VIDEO_SRC, duration: VIDEO_DURATION },
      items: [
        {
          id: "c1",
          title: "Range",
          hook: {
            type: "non-blocking",
            start: 30,
            end: 45,
            placement: { x: 50, y: 50, width: 20, height: 20 },
            revealBehavior: "click",
          },
          content: {
            contentTypeId: "quiz-editor",
            version: 1,
            data: { question: "Q", options: ["a", "b"], correctIndex: 0 },
          },
        },
      ],
    };
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={nonBlockingDoc}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    fireEvent.click(await screen.findByTestId("timeline-keyframe"));

    // Start beyond the duration: the origin is bounded inside the
    // video (moving the start keeps the duration, so the end is
    // clamped too).
    commitTime("inspector-panel-start", "1:40");

    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const first = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    const firstHook = first?.items?.[0]?.hook as {
      start?: number;
      end?: number;
    };
    expect(firstHook.start).toBe(59);
    expect(firstHook.end).toBe(60);
  });

  it("add-at-playhead clamps the default non-blocking range to the video duration", async () => {
    // Gate 4 Material #1: the default 10s range must not extend past
    // the video end when the playhead sits within 10s of it.
    const onSave = vi.fn();
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    // Move the playhead to 55s of 60s: stub the video's currentTime and
    // fire timeupdate so handleTimeUpdate reads it.
    const video = (await waitFor(() => {
      const v = container.querySelector(
        '[data-testid="interlace-editor-preview-video"]',
      ) as HTMLVideoElement | null;
      if (!v) throw new Error("expected preview video");
      return v;
    })) as HTMLVideoElement;
    Object.defineProperty(video, "currentTime", {
      configurable: true,
      get: () => 55,
      set: vi.fn(),
    });
    fireEvent.timeUpdate(video);

    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    fireEvent.click(screen.getByTestId("inspector-panel-type-non-blocking"));

    // Pending hooks are not serialized — pick the content type to
    // materialize (which also names it) before saving.
    fireEvent.click(await screen.findByRole("radio", { name: "quiz-editor" }));

    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    const hook = last?.items?.[1]?.hook as { start?: number; end?: number };
    expect(hook.start).toBe(55);
    expect(hook.end).toBe(60); // clamped to duration, not 55 + 10
  });

  it("end-to-end: content editor edits propagate to the saved document", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    // Select the loaded item via the timeline keyframe. The Hook
    // section shows the details and — the hook already has a content
    // type — the inline content editor mounts it.
    const entry = await screen.findByTestId("timeline-keyframe");
    fireEvent.click(entry);

    const editor = await screen.findByTestId("content-type-editor");
    expect(editor.textContent).toBe("Q1");

    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    const data = last?.items?.[0]?.content?.data as
      | { question?: string }
      | undefined;
    expect(data?.question).toBe("Q1");
  });

  it("re-typing a hook resets its content data and preserves time/title", async () => {
    // Phase 6: choosing a different content type rebuilds the hook
    // with the new type's default data; time, placement, and title
    // are preserved.
    const registry = new ContentTypeRegistry();
    registry.register(makeQuizContentType());
    registry.register({
      getId: () => "poll",
      getVersion: () => 1,
      getMaximumScore: () => undefined,
      renderEditor: () => {},
      renderPlayback: () => {},
    });
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={registry}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    fireEvent.click(await screen.findByTestId("timeline-keyframe"));

    // "Change type" reveals the choices; choose "poll" to re-type.
    fireEvent.click(screen.getByTestId("inspector-panel-change-type"));
    fireEvent.click(screen.getByRole("radio", { name: "poll" }));

    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    const item = last?.items?.[0];
    expect(item?.content?.contentTypeId).toBe("poll");
    expect(item?.content?.data).toEqual({});
    expect(item?.title).toBe("Quiz 1");
    expect((item?.hook as { timestamp?: number }).timestamp).toBe(10);
  });

  it("re-selecting the current content type is a no-op (data preserved)", async () => {
    // Phase 6 (Gate 6): re-selecting the current type must not
    // rebuild the hook with default data — the authored content is
    // untouched.
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    fireEvent.click(await screen.findByTestId("timeline-keyframe"));

    // Open the choices and re-select the SAME type.
    fireEvent.click(screen.getByTestId("inspector-panel-change-type"));
    fireEvent.click(screen.getByRole("radio", { name: "quiz-editor" }));

    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    const item = last?.items?.[0];
    expect(item?.content?.contentTypeId).toBe("quiz-editor");
    // The authored data is untouched (no default-data rebuild).
    expect(item?.content?.data).toEqual({
      question: "Q1",
      options: ["a", "b"],
      correctIndex: 0,
    });
  });

  it("clicking the timeline track background deselects the selected hook", async () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    fireEvent.click(await screen.findByTestId("timeline-keyframe"));
    expect(await screen.findByTestId("inspector-panel")).toBeInTheDocument();
    expect(screen.getByTestId("interaction-c1-header")).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    // A background click on the track (not on a keyframe) clears the
    // selection; the row collapses but the list stays.
    fireEvent.pointerDown(screen.getByTestId("keyframe-timeline-track"));
    await waitFor(() => {
      expect(screen.queryByTestId("inspector-panel")).toBeNull();
    });
    expect(screen.getByTestId("interaction-c1-header")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByTestId("interactions-panel")).toBeInTheDocument();
  });

  it("deselecting keeps a pending hook as a re-selectable draft", async () => {
    // Phase 6 (Gate 6): deselecting clears the selection but a
    // pending hook survives as a re-selectable draft.
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    expect(
      (await screen.findAllByText("Untitled interaction")).length,
    ).toBeGreaterThan(0);

    // Deselect via the track background: the selection clears (the
    // row collapses) but the pending draft stays.
    fireEvent.pointerDown(screen.getByTestId("keyframe-timeline-track"));
    await waitFor(() => {
      expect(screen.queryByTestId("inspector-panel")).toBeNull();
    });
    expect(
      (await screen.findAllByText("Untitled interaction")).length,
    ).toBeGreaterThan(0);

    // Re-select: the row expands again.
    fireEvent.click(screen.getAllByText("Untitled interaction")[0]!);
    expect(await screen.findByTestId("inspector-panel")).toBeInTheDocument();
  });

  it("replace flow: cancel restores the authoring surface and keeps existing items", async () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    // Open replace.
    fireEvent.click(screen.getByTestId("interlace-editor-replace-video"));
    expect(
      await screen.findByTestId("interlace-editor-cancel-replace"),
    ).toBeInTheDocument();

    // Cancel returns to the authoring surface.
    fireEvent.click(screen.getByTestId("interlace-editor-cancel-replace"));
    await waitFor(() => {
      expect(screen.getByTestId("interlace-editor-video")).toBeInTheDocument();
    });
  });

  it("replace flow: cancel restores the authoring surface and keeps existing items", async () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId("interlace-editor-replace-video"));
    expect(
      await screen.findByTestId("interlace-editor-cancel-replace"),
    ).toBeInTheDocument();

    // Cancel returns to the authoring surface.
    fireEvent.click(screen.getByTestId("interlace-editor-cancel-replace"));
    await waitFor(() => {
      expect(screen.getByTestId("interlace-editor-video")).toBeInTheDocument();
    });
    // The existing item is still there.
    expect(screen.getAllByText("Quiz 1").length).toBeGreaterThan(0);
  });

  it("replace flow: commit with a new URL keeps the existing items and writes the new src", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    fireEvent.click(screen.getByTestId("interlace-editor-replace-video"));
    const urlInput = await screen.findByTestId("video-source-input-url");
    fireEvent.change(urlInput, {
      target: { value: "https://new.example.com/v.mp4" },
    });
    fireEvent.click(screen.getByTestId("video-source-input-apply"));

    await waitFor(() => {
      expect(screen.getByTestId("interlace-editor-video")).toBeInTheDocument();
    });

    // Existing item survives the replace.
    expect(screen.getAllByText("Quiz 1").length).toBeGreaterThan(0);

    // Save and assert the new src.
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    expect(last?.video?.src).toBe("https://new.example.com/v.mp4");
    expect(last?.items?.length).toBe(1);
  });

  it("same-URL replace preserves the previously reported duration", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={{ video: { src: VIDEO_SRC, duration: 0 }, items: [] }}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );

    // Simulate the preview <video> reporting a duration.
    const video = screen.getByTestId(
      "interlace-editor-preview-video",
    ) as HTMLVideoElement;
    Object.defineProperty(video, "duration", {
      value: 123,
      configurable: true,
    });
    fireEvent.loadedMetadata(video);

    // User clicks replace and re-applies the *same* URL.
    fireEvent.click(screen.getByTestId("interlace-editor-replace-video"));
    const urlInput = await screen.findByTestId("video-source-input-url");
    fireEvent.change(urlInput, { target: { value: VIDEO_SRC } });
    fireEvent.click(screen.getByTestId("video-source-input-apply"));

    // Save and assert the duration survived the same-URL replace.
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const last = onSave.mock.calls[onSave.mock.calls.length - 1]?.[0] as
      | SerializedInteractiveMediaDocument
      | undefined;
    expect(last?.video?.duration).toBe(123);
  });

  it("forwards strings.videoSource to the embedded VideoSourceInput", () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
        strings={{
          videoSource: {
            noVideoSelectedLabel: "Pick a video to begin.",
          },
        }}
      />,
    );

    expect(screen.getByTestId("video-source-input-empty")).toHaveTextContent(
      "Pick a video to begin.",
    );
  });

  it("applies the preview label override on the video toolbar", () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
        strings={{
          previewLabel: "Open preview",
        }}
      />,
    );

    // The placement overlay only renders when an item is selected; the
    // toolbar (duration + replace + preview) is always visible.
    expect(
      screen.getByTestId("interlace-editor-open-preview"),
    ).toHaveTextContent("Open preview");
  });

  it("clicking a timeline entry seeks the video to the hook's anchor time", async () => {
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    // Wait for the preview <video> to mount.
    const video = await waitFor(() => {
      const v = container.querySelector(
        '[data-testid="interlace-editor-preview-video"]',
      ) as HTMLVideoElement | null;
      if (!v) throw new Error("expected preview video");
      return v;
    });

    // Simulate the video having loaded metadata (jsdom does not
    // dispatch loadedmetadata automatically; the component reads
    // `duration` lazily on its own effect).
    Object.defineProperty(video, "duration", {
      value: 60,
      configurable: true,
    });
    fireEvent.loadedMetadata(video);

    // Select the loaded item (timestamp 10s). The click handler should
    // seek the video to 10s.
    const entry = await screen.findByTestId("timeline-keyframe");
    fireEvent.click(entry);

    expect(video.currentTime).toBe(10);
  });

  it("clicking a non-blocking timeline entry seeks the video to the start time", async () => {
    const doc: SerializedInteractiveMediaDocument = {
      video: { src: VIDEO_SRC, duration: VIDEO_DURATION },
      items: [
        {
          id: "c1",
          title: "Poll 1",
          hook: {
            type: "non-blocking",
            start: 25,
            end: 40,
            placement: { x: 50, y: 50, width: 20, height: 20 },
            revealBehavior: "click",
          },
          content: {
            contentTypeId: "quiz-editor",
            version: 1,
            data: { question: "", options: ["", ""], correctIndex: 0 },
          },
        },
      ],
    };
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={doc}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    const video = await waitFor(() => {
      const v = container.querySelector(
        '[data-testid="interlace-editor-preview-video"]',
      ) as HTMLVideoElement | null;
      if (!v) throw new Error("expected preview video");
      return v;
    });
    Object.defineProperty(video, "duration", {
      value: 60,
      configurable: true,
    });
    fireEvent.loadedMetadata(video);

    const entry = await screen.findByTestId("timeline-keyframe");
    fireEvent.click(entry);

    // Non-blocking: seeks to `start`, not to `end`.
    expect(video.currentTime).toBe(25);
  });

  it("EditorStrings extends the core Strings base (compile-time assignment check)", () => {
    // The line below fails to compile if EditorStrings stops
    // extending Strings. The runtime assertions confirm every
    // core field is present on the editor defaults.
    const fromCore: CoreStrings = DEFAULT_EDITOR_STRINGS;
    expect(fromCore.cancelLabel).toBe("Cancel");
    expect(fromCore.closeLabel).toBe("Close");
    expect(fromCore.submitLabel).toBe("Submit");
  });

  it("clicking a timeline entry shows the Hook section with the content editor", async () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    const entry = await screen.findByTestId("timeline-keyframe");
    fireEvent.click(entry);

    // The Hook section appears with the hook's details, and — the
    // hook already has a content type — the inline content editor
    // mounts.
    expect(await screen.findByTestId("inspector-panel")).toBeInTheDocument();
    expect(
      await screen.findByTestId("content-type-editor"),
    ).toBeInTheDocument();
  });

  it("clicking a different timeline entry re-seeks and updates the Hook section", async () => {
    const doc: SerializedInteractiveMediaDocument = {
      video: { src: VIDEO_SRC, duration: VIDEO_DURATION },
      items: [
        {
          id: "c1",
          title: "First",
          hook: {
            type: "blocking",
            timestamp: 10,
            placement: { x: 50, y: 50, width: 20, height: 20 },
          },
          content: {
            contentTypeId: "quiz-editor",
            version: 1,
            data: { question: "Q1", options: ["a", "b"], correctIndex: 0 },
          },
        },
        {
          id: "c2",
          title: "Second",
          hook: {
            type: "blocking",
            timestamp: 30,
            placement: { x: 50, y: 50, width: 20, height: 20 },
          },
          content: {
            contentTypeId: "quiz-editor",
            version: 1,
            data: { question: "Q2", options: ["c", "d"], correctIndex: 0 },
          },
        },
      ],
    };
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={doc}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    const video = await waitFor(() => {
      const v = container.querySelector(
        '[data-testid="interlace-editor-preview-video"]',
      ) as HTMLVideoElement | null;
      if (!v) throw new Error("expected preview video");
      return v;
    });
    Object.defineProperty(video, "duration", {
      value: 60,
      configurable: true,
    });
    fireEvent.loadedMetadata(video);

    const entries = await screen.findAllByTestId("timeline-keyframe");
    fireEvent.click(entries[0]!);
    expect(video.currentTime).toBe(10);
    expect(await screen.findByTestId("inspector-panel")).toBeInTheDocument();

    // A different entry is clicked: re-seek and the Hook section
    // re-renders with that hook's content.
    fireEvent.click(entries[1]!);
    expect(video.currentTime).toBe(30);
    const editor = await screen.findByTestId("content-type-editor");
    expect(editor.textContent).toBe("Q2");
  });

  it("deferred seek is applied when the video later reports loadedmetadata", async () => {
    // Simulate the real-browser behavior: the video's `currentTime`
    // setter throws before metadata is loaded. The click should defer
    // the seek into `pendingSeekRef`, and the next `loadedmetadata`
    // event should consume it.
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    const video = await waitFor(() => {
      const v = container.querySelector(
        '[data-testid="interlace-editor-preview-video"]',
      ) as HTMLVideoElement | null;
      if (!v) throw new Error("expected preview video");
      return v;
    });
    // First: the setter throws (pre-metadata).
    let setterCalls = 0;
    let postMetadataSetterCalls = 0;
    let metadataReady = false;
    Object.defineProperty(video, "currentTime", {
      configurable: true,
      get: () => 0,
      set: () => {
        setterCalls += 1;
        if (metadataReady) {
          postMetadataSetterCalls += 1;
        } else {
          throw new Error("InvalidStateError");
        }
      },
    });
    // duration is not yet known.
    Object.defineProperty(video, "duration", {
      configurable: true,
      get: () => Number.NaN,
    });

    const entry = await screen.findByTestId("timeline-keyframe");
    fireEvent.click(entry);
    // The throw path was hit exactly once and the seek was deferred.
    expect(setterCalls).toBe(1);
    expect(postMetadataSetterCalls).toBe(0);

    // Now simulate `loadedmetadata` reporting a real duration. The
    // pending seek should be applied.
    metadataReady = true;
    Object.defineProperty(video, "duration", {
      configurable: true,
      get: () => 60,
    });
    fireEvent.loadedMetadata(video);

    await waitFor(() => {
      expect(postMetadataSetterCalls).toBe(1);
    });
  });

  it("seek handles a video that has not yet loaded metadata (no throw)", async () => {
    // jsdom's HTMLVideoElement does not have a `currentTime` setter
    // that throws, but a real browser does for a video with no
    // metadata. We simulate by stubbing the setter to throw and
    // asserting the click does not surface an unhandled error.
    const setter = vi.fn(() => {
      throw new Error("InvalidStateError");
    });
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    const video = await waitFor(() => {
      const v = container.querySelector(
        '[data-testid="interlace-editor-preview-video"]',
      ) as HTMLVideoElement | null;
      if (!v) throw new Error("expected preview video");
      return v;
    });
    Object.defineProperty(video, "currentTime", {
      configurable: true,
      set: setter,
      get: () => 0,
    });

    const entry = await screen.findByTestId("timeline-keyframe");
    // The click should not throw; the Hook section still shows.
    fireEvent.click(entry);
    expect(await screen.findByTestId("inspector-panel")).toBeInTheDocument();
    expect(setter).toHaveBeenCalledWith(10);
  });

  it("does not remount or re-update the content editor on unrelated re-renders", async () => {
    // This pins the composition-level wiring in InterlaceEditor: the
    // inline content editor's `data` prop must be memoized against the
    // selected ContentInstance so an unrelated parent re-render does
    // not cause the editor to fall back to a remount. A future
    // refactor that inlines `selectedData` would regress this
    // silently.
    const { contentType, renderEditor, updateEditor } = makeTrackedQuizType();
    const registry = new ContentTypeRegistry();
    registry.register(contentType);
    registry.register({
      getId: () => "poll",
      getVersion: () => 1,
      getMaximumScore: () => undefined,
      renderEditor: () => {},
      renderPlayback: () => {},
    });

    // The document identity must be stable across Harness renders — a
    // new object per render would trigger the documented reload path
    // (new ContentInstances → new editor data → updateEditor), which
    // is correct behavior for a changed document, not an unrelated
    // re-render.
    const document = makePopulatedDocument();

    function Harness() {
      const [, force] = useState(0);
      return (
        <>
          <button onClick={() => force((n) => n + 1)} data-testid="force">
            force
          </button>
          <InterlaceEditor
            contentTypeRegistry={registry}
            document={document}
            onUpload={vi.fn(async () => "x")}
            onSave={vi.fn()}
          />
        </>
      );
    }

    const { container } = render(<Harness />);

    // Select the item via the timeline keyframe. The Hook section
    // shows the details and mounts the inline content editor.
    const entry = await screen.findByTestId("timeline-keyframe");
    fireEvent.click(entry);

    await waitFor(() => expect(renderEditor).toHaveBeenCalledTimes(1));

    // The tracked content type renders its input directly into the
    // inline editor's container div.
    const editorBody = container.querySelector(
      '[data-testid="content-type-editor"]',
    );
    if (!editorBody) throw new Error("expected content editor body");
    const input = editorBody.querySelector(".quiz-question");
    if (!(input instanceof HTMLInputElement)) {
      throw new Error("expected question input");
    }

    // Edit triggers onChange → the editor's data prop changes →
    // updateEditor is called (not renderEditor).
    fireEvent.input(input, { target: { value: "Hello" } });

    await waitFor(() => expect(updateEditor).toHaveBeenCalledTimes(1));
    expect(renderEditor).toHaveBeenCalledTimes(1);

    // Force an unrelated parent re-render (registry identity stable,
    // document unchanged). The memoized editor data must keep the
    // editor mounted and un-updated.
    fireEvent.click(screen.getByTestId("force"));

    expect(renderEditor).toHaveBeenCalledTimes(1);
    expect(updateEditor).toHaveBeenCalledTimes(1);
  });
});

describe("InterlaceEditor playback source", () => {
  const HLS_SRC = "https://example.com/stream/master.m3u8";

  it("plays playbackSrc instead of the document src but saves the document src", () => {
    const onSave = vi.fn();
    const onDirtyChange = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        playbackSrc={HLS_SRC}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
        onDirtyChange={onDirtyChange}
      />,
    );

    const video = screen.getByTestId(
      "interlace-editor-preview-video",
    ) as HTMLVideoElement;
    expect(video.getAttribute("src")).toBe(HLS_SRC);
    expect(onDirtyChange).not.toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const doc = onSave.mock.calls[0]?.[0] as SerializedInteractiveMediaDocument;
    expect(doc.video.src).toBe(VIDEO_SRC);
  });

  it("sets the src attribute to the document src without attachMedia", () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    expect(
      screen.getByTestId("interlace-editor-preview-video").getAttribute("src"),
    ).toBe(VIDEO_SRC);
  });

  it("calls attachMedia with the video element and playbackSrc instead of setting src", () => {
    const attachMedia = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        playbackSrc={HLS_SRC}
        attachMedia={attachMedia}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    const video = screen.getByTestId("interlace-editor-preview-video");
    expect(video.hasAttribute("src")).toBe(false);
    expect(attachMedia).toHaveBeenCalledTimes(1);
    expect(attachMedia).toHaveBeenCalledWith(video, HLS_SRC);
  });

  it("attaches the document src when only attachMedia is given", () => {
    const attachMedia = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        attachMedia={attachMedia}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    expect(attachMedia).toHaveBeenCalledWith(
      screen.getByTestId("interlace-editor-preview-video"),
      VIDEO_SRC,
    );
  });

  it("cleans up before re-attaching on a source change and on unmount", () => {
    const cleanups: Array<ReturnType<typeof vi.fn>> = [];
    const attachMedia = vi.fn((_video: HTMLVideoElement, _src: string) => {
      const cleanup = vi.fn();
      cleanups.push(cleanup);
      return cleanup;
    });
    const props = {
      contentTypeRegistry: makeRegistry(),
      document: makeDocument(),
      onUpload: vi.fn(async () => "x"),
      onSave: vi.fn(),
    };
    const { rerender, unmount } = render(
      <InterlaceEditor
        {...props}
        playbackSrc={HLS_SRC}
        attachMedia={attachMedia}
      />,
    );
    const video = screen.getByTestId("interlace-editor-preview-video");

    // A new loader identity alone does not re-attach.
    rerender(
      <InterlaceEditor
        {...props}
        playbackSrc={HLS_SRC}
        attachMedia={(v, s) => attachMedia(v, s)}
      />,
    );
    expect(attachMedia).toHaveBeenCalledTimes(1);

    const NEXT = "https://example.com/stream/saver.m3u8";
    rerender(
      <InterlaceEditor
        {...props}
        playbackSrc={NEXT}
        attachMedia={attachMedia}
      />,
    );
    expect(cleanups[0]).toHaveBeenCalledTimes(1);
    expect(attachMedia).toHaveBeenCalledTimes(2);
    // Same element: a playback-src change does not remount the video.
    expect(attachMedia).toHaveBeenLastCalledWith(video, NEXT);
    expect(screen.getByTestId("interlace-editor-preview-video")).toBe(video);

    unmount();
    expect(cleanups[1]).toHaveBeenCalledTimes(1);
  });

  it("detaches while the source step is shown and re-attaches on cancel", () => {
    const cleanup = vi.fn();
    const attachMedia = vi.fn(() => cleanup);
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        attachMedia={attachMedia}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId("interlace-editor-replace-video"));
    expect(cleanup).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("interlace-editor-cancel-replace"));
    expect(attachMedia).toHaveBeenCalledTimes(2);
    expect(attachMedia).toHaveBeenLastCalledWith(
      screen.getByTestId("interlace-editor-preview-video"),
      VIDEO_SRC,
    );
  });

  it("uses the same loader for the preview and cleans it up on close", async () => {
    const previewCleanup = vi.fn();
    const attachMedia = vi.fn(
      (video: HTMLVideoElement): (() => void) | undefined =>
        video.dataset.testid === "preview-modal-video"
          ? previewCleanup
          : undefined,
    );
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        playbackSrc={HLS_SRC}
        attachMedia={attachMedia}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    (
      screen.getByTestId("interlace-editor-preview-video") as HTMLVideoElement
    ).pause = vi.fn();

    fireEvent.click(screen.getByTestId("interlace-editor-open-preview"));
    const previewVideo = await screen.findByTestId("preview-modal-video");
    expect(previewVideo.hasAttribute("src")).toBe(false);
    expect(attachMedia).toHaveBeenCalledWith(previewVideo, HLS_SRC);

    fireEvent.click(screen.getByTestId("preview-modal-close"));
    await waitFor(() => expect(previewCleanup).toHaveBeenCalledTimes(1));
  });
});

describe("InterlaceEditor createVideoAdapter", () => {
  const HLS_SRC = "https://example.com/stream/master.m3u8";

  /** A real native adapter (it wraps the <video>) with quality levels. */
  function makeFactory(levels = [720, 480, 240]) {
    const created: Array<NativeVideoAdapter & { src: string }> = [];
    const factory = vi.fn((video: HTMLVideoElement, src: string) => {
      const adapter = Object.assign(new NativeVideoAdapter(video), {
        src,
        getQualityLevels: () =>
          levels.map((height, id) => ({ id, height, label: `${height}p` })),
        getQualityLevel: () => -1,
        getActiveQualityLevel: () => null,
        setQualityLevel: vi.fn(),
      });
      vi.spyOn(adapter, "destroy");
      created.push(adapter);
      return adapter;
    });
    return { factory, created };
  }

  const baseProps = () => ({
    contentTypeRegistry: makeRegistry(),
    onUpload: vi.fn(async () => "x"),
    onSave: vi.fn(),
  });

  it("creates an adapter for the authoring video instead of setting src or calling attachMedia", () => {
    const { factory } = makeFactory();
    const attachMedia = vi.fn();
    render(
      <InterlaceEditor
        {...baseProps()}
        document={makeDocument()}
        playbackSrc={HLS_SRC}
        attachMedia={attachMedia}
        createVideoAdapter={factory}
      />,
    );
    const video = screen.getByTestId("interlace-editor-preview-video");
    expect(video.hasAttribute("src")).toBe(false);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(factory).toHaveBeenCalledWith(video, HLS_SRC);
    expect(attachMedia).not.toHaveBeenCalled();
  });

  it("shows the quality control over the authoring video when the adapter has levels", () => {
    const { factory } = makeFactory();
    render(
      <InterlaceEditor
        {...baseProps()}
        document={makeDocument()}
        createVideoAdapter={factory}
      />,
    );
    const frame = screen.getByTestId("interlace-editor-video");
    expect(
      within(frame).getByRole("button", { name: /^Quality:/ }),
    ).toBeInTheDocument();
  });

  it("hides the quality control while a hook is selected for placement", () => {
    const { factory } = makeFactory();
    render(
      <InterlaceEditor
        {...baseProps()}
        document={makePopulatedDocument()}
        createVideoAdapter={factory}
      />,
    );
    expect(
      screen.getByRole("button", { name: /^Quality:/ }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Quiz 1 — / }));
    expect(screen.getByTestId("placement-editor")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Quality:/ })).toBeNull();
  });

  it("shows no quality control for a single level", () => {
    const { factory } = makeFactory([360]);
    render(
      <InterlaceEditor
        {...baseProps()}
        document={makeDocument()}
        createVideoAdapter={factory}
      />,
    );
    expect(screen.queryByRole("button", { name: /^Quality:/ })).toBeNull();
  });

  it("re-creates the adapter on a source change and destroys it on unmount", () => {
    const { factory, created } = makeFactory();
    const props = { ...baseProps(), createVideoAdapter: factory };
    const { rerender, unmount } = render(
      <InterlaceEditor {...props} document={makeDocument()} />,
    );
    // A new playback source: same element, new adapter.
    rerender(
      <InterlaceEditor
        {...props}
        document={makeDocument()}
        playbackSrc={HLS_SRC}
      />,
    );
    expect(created).toHaveLength(2);
    expect(created[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(created[1]!.src).toBe(HLS_SRC);

    // A new document video remounts the (wrapped) element without errors.
    const OTHER = "https://example.com/other.mp4";
    rerender(
      <InterlaceEditor
        {...props}
        document={makeDocument({ video: { src: OTHER, duration: 30 } })}
      />,
    );
    expect(created.at(-1)!.src).toBe(OTHER);
    expect(created[1]!.destroy).toHaveBeenCalledTimes(1);

    unmount();
    expect(created.at(-1)!.destroy).toHaveBeenCalledTimes(1);
  });
});

describe("InterlaceEditor layout options and handle", () => {
  const baseProps = () => ({
    contentTypeRegistry: makeRegistry(),
    onUpload: vi.fn(async () => "x"),
    onSave: vi.fn(),
  });

  it("does not repeat the select-a-hook hint while there are no hooks", () => {
    render(<InterlaceEditor {...baseProps()} document={makeDocument()} />);
    expect(screen.queryByTestId("interlace-editor-selection-hint")).toBeNull();
    expect(screen.getAllByText(/No interactions yet/).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByTestId("interactions-panel-empty")).toBeInTheDocument();
  });

  it("hides the Replace video button when asked, and replaceVideo() still works", () => {
    const ref = createRef<InterlaceEditorHandle>();
    render(
      <InterlaceEditor
        {...baseProps()}
        ref={ref}
        document={makeDocument()}
        showReplaceVideoButton={false}
      />,
    );
    expect(screen.queryByTestId("interlace-editor-replace-video")).toBeNull();

    let result = false;
    act(() => {
      result = ref.current!.replaceVideo();
    });
    expect(result).toBe(true);
    expect(screen.getByTestId("video-source-input-file")).toBeInTheDocument();
    // Nothing to save, preview or replace on the source step.
    expect(ref.current!.save()).toBe(false);
    expect(ref.current!.openPreview()).toBe(false);
  });

  it("save() and openPreview() act like the header buttons", () => {
    const ref = createRef<InterlaceEditorHandle>();
    const props = baseProps();
    render(<InterlaceEditor {...props} ref={ref} document={makeDocument()} />);

    act(() => {
      expect(ref.current!.save()).toBe(true);
    });
    expect(props.onSave).toHaveBeenCalledTimes(1);
    act(() => {
      expect(ref.current!.openPreview()).toBe(true);
    });
    expect(screen.getByTestId("preview-modal")).toBeInTheDocument();
  });

  it("getCurrentTime() reports the authoring video's playhead", () => {
    const ref = createRef<InterlaceEditorHandle>();
    const { container } = render(
      <InterlaceEditor {...baseProps()} ref={ref} document={makeDocument()} />,
    );
    const video = container.querySelector("video")!;
    video.currentTime = 12.5;
    expect(ref.current!.getCurrentTime()).toBe(12.5);

    act(() => {
      ref.current!.replaceVideo();
    });
    expect(ref.current!.getCurrentTime()).toBeNull();
  });

  it("the timeline follows the playhead only while the video plays", () => {
    const { container } = render(
      <InterlaceEditor {...baseProps()} document={makeDocument()} />,
    );
    const video = container.querySelector("video")!;
    const scroll = screen.getByTestId("keyframe-timeline-scroll");
    const playTo = (seconds: number) => {
      video.currentTime = seconds;
      fireEvent.timeUpdate(video);
    };

    playTo(30);
    expect(scroll.scrollLeft).toBe(0); // paused: the view stays put

    fireEvent.play(video);
    playTo(31);
    expect(scroll.scrollLeft).toBeGreaterThan(0);

    fireEvent.pause(video);
    scroll.scrollLeft = 0;
    playTo(40);
    expect(scroll.scrollLeft).toBe(0);
  });

  it("shows host header actions before Preview and Save", () => {
    render(
      <InterlaceEditor
        {...baseProps()}
        document={makeDocument()}
        headerActions={<button type="button">Cancel</button>}
      />,
    );
    const actions = screen.getByTestId("interlace-editor-header-actions");
    const labels = within(actions)
      .getAllByRole("button")
      .map((b) => b.textContent);
    expect(labels).toEqual(["Cancel", "Preview", "Save"]);
  });

  it("shows host content under the video, above the timeline", () => {
    render(
      <InterlaceEditor
        {...baseProps()}
        document={makeDocument()}
        belowVideo={<div data-testid="host-thumbnail">Thumbnail</div>}
      />,
    );
    const slot = screen.getByTestId("host-thumbnail");
    const video = screen.getByTestId("interlace-editor-preview-video");
    const timeline = screen.getByTestId("keyframe-timeline-add");
    expect(
      video.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      slot.compareDocumentPosition(timeline) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows a docked-anchor preview for the selected overlay and saves its dock", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        {...baseProps()}
        onSave={onSave}
        document={{
          video: { src: VIDEO_SRC, duration: VIDEO_DURATION },
          items: [
            {
              id: "c1",
              title: "Overlay",
              hook: {
                type: "non-blocking",
                start: 30,
                end: 45,
                placement: { x: 50, y: 50, width: 20, height: 20 },
                revealBehavior: "click",
              },
              content: {
                contentTypeId: "quiz-editor",
                version: 1,
                data: { question: "Q", options: ["a", "b"], correctIndex: 0 },
              },
            },
          ],
        }}
      />,
    );
    fireEvent.click(await screen.findByTestId("timeline-keyframe"));
    const preview = screen.getByTestId("interlace-editor-dock-preview");
    expect(preview.querySelector("[data-dock]")).toHaveAttribute(
      "data-dock",
      "bottom",
    );
    expect(screen.queryByTestId("placement-editor")).toBeNull();
    fireEvent.click(screen.getByTestId("inspector-panel-dock-left"));
    await waitFor(() =>
      expect(
        screen
          .getByTestId("interlace-editor-dock-preview")
          .querySelector("[data-dock]"),
      ).toHaveAttribute("data-dock", "left"),
    );
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const saved = onSave.mock.calls.at(
      -1,
    )?.[0] as SerializedInteractiveMediaDocument;
    expect(saved.items[0]?.hook).toMatchObject({ dock: "left" });
  });

  it("keeps host header actions on the video step", () => {
    render(
      <InterlaceEditor
        {...baseProps()}
        headerActions={<button type="button">Cancel</button>}
      />,
    );
    expect(screen.getByTestId("video-source-input-file")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("interlace-editor-header-actions")).getByRole(
        "button",
        { name: "Cancel" },
      ),
    ).toBeInTheDocument();
  });

  it("keeps the pinned video column below a pinned header", () => {
    const offsetHeight = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockReturnValue(52);
    // Wide layout: report a 1400px-wide editor to the size observers.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private readonly callback: (entries: unknown[]) => void) {}
        observe(target: Element) {
          this.callback([{ target, contentRect: { width: 1400 } }]);
        }
        disconnect() {}
      },
    );
    render(
      <InterlaceEditor
        {...baseProps()}
        document={makeDocument()}
        stickyHeader
      />,
    );
    const column = screen.getByTestId("interlace-editor-layout-wide")
      .firstElementChild as HTMLElement;
    expect(column.style.position).toBe("sticky");
    expect(column.style.top).toBe("60px"); // 52px header + 8px gap
    offsetHeight.mockRestore();
    vi.unstubAllGlobals();
  });

  it.each([
    [876, true],
    [720, true],
    [719, false],
  ])("a %ipx-wide editor uses two columns: %s", (width, wide) => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private readonly callback: (entries: unknown[]) => void) {}
        observe(target: Element) {
          this.callback([{ target, contentRect: { width } }]);
        }
        disconnect() {}
      },
    );
    render(<InterlaceEditor {...baseProps()} document={makeDocument()} />);
    const layout = screen.queryByTestId("interlace-editor-layout-wide");
    if (wide) {
      expect(layout!.children[1]).toContainElement(
        screen.getByTestId("interactions-panel"),
      );
      expect((layout!.firstElementChild as HTMLElement).style.position).toBe(
        "sticky",
      );
    } else {
      expect(layout).toBeNull();
    }
    vi.unstubAllGlobals();
  });

  it("can hide its Save button and still save through the handle", () => {
    const ref = createRef<InterlaceEditorHandle>();
    const props = baseProps();
    render(
      <InterlaceEditor
        {...props}
        ref={ref}
        document={makeDocument()}
        showSaveButton={false}
      />,
    );
    expect(screen.queryByTestId("interlace-editor-save")).toBeNull();
    expect(
      screen.getByTestId("interlace-editor-open-preview"),
    ).toBeInTheDocument();
    act(() => {
      expect(ref.current!.save()).toBe(true);
    });
    expect(props.onSave).toHaveBeenCalledTimes(1);
  });

  it("titles the video step 'Uploading video…' during an upload", () => {
    render(
      <InterlaceEditor
        {...baseProps()}
        onUpload={() => new Promise<string>(() => {})}
      />,
    );
    expect(screen.getByText("Add a video")).toBeInTheDocument();
    const input = screen.getByTestId(
      "video-source-input-file",
    ) as HTMLInputElement;
    Object.defineProperty(input, "files", {
      value: [new File(["x"], "lecture.mp4", { type: "video/mp4" })],
      configurable: true,
    });
    fireEvent.change(input);
    expect(screen.getByText("Uploading video…")).toBeInTheDocument();
    expect(screen.queryByText("Add a video")).toBeNull();
  });

  it("can hide its Preview button and still open the preview through the handle", () => {
    const ref = createRef<InterlaceEditorHandle>();
    render(
      <InterlaceEditor
        {...baseProps()}
        ref={ref}
        document={makeDocument()}
        showPreviewButton={false}
      />,
    );
    expect(screen.queryByTestId("interlace-editor-open-preview")).toBeNull();
    act(() => {
      expect(ref.current!.openPreview()).toBe(true);
    });
    expect(screen.getByTestId("preview-modal")).toBeInTheDocument();
  });

  it("reports when the video step shows and hides", () => {
    const ref = createRef<InterlaceEditorHandle>();
    const onSourceStepChange = vi.fn();
    render(
      <InterlaceEditor
        {...baseProps()}
        ref={ref}
        document={makeDocument()}
        onSourceStepChange={onSourceStepChange}
      />,
    );
    expect(onSourceStepChange).toHaveBeenLastCalledWith(false);
    act(() => {
      ref.current!.replaceVideo();
    });
    expect(onSourceStepChange).toHaveBeenLastCalledWith(true);
  });

  it("offsets its pinned header and video column below a host's pinned bar", () => {
    const offsetHeight = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockReturnValue(52);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private readonly callback: (entries: unknown[]) => void) {}
        observe(target: Element) {
          this.callback([{ target, contentRect: { width: 1400 } }]);
        }
        disconnect() {}
      },
    );
    render(
      <InterlaceEditor
        {...baseProps()}
        document={makeDocument()}
        stickyHeader
        stickyOffset={70}
      />,
    );
    expect(screen.getByTestId("interlace-editor-header").style.top).toBe(
      "70px",
    );
    const column = screen.getByTestId("interlace-editor-layout-wide")
      .firstElementChild as HTMLElement;
    expect(column.style.top).toBe("130px"); // 70 + 52 header + 8 gap
    offsetHeight.mockRestore();
    vi.unstubAllGlobals();
  });

  it("can pin the header", () => {
    render(
      <InterlaceEditor
        {...baseProps()}
        document={makeDocument()}
        stickyHeader
      />,
    );
    expect(screen.getByTestId("interlace-editor-header").style.position).toBe(
      "sticky",
    );
  });
});

describe("InterlaceEditor onDirtyChange", () => {
  const lastDirty = (fn: ReturnType<typeof vi.fn>) =>
    fn.mock.calls[fn.mock.calls.length - 1]?.[0];

  it("stays clean after loading a document, including a duration correction", async () => {
    const onDirtyChange = vi.fn();
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
        onDirtyChange={onDirtyChange}
      />,
    );
    await waitFor(() => {
      expect(screen.getAllByText("Quiz 1").length).toBeGreaterThan(0);
    });

    // The editor corrects the stored duration from the video's metadata;
    // that is not an author edit.
    const video = container.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(video, "duration", {
      configurable: true,
      value: 61.5,
    });
    fireEvent.loadedMetadata(video);

    expect(onDirtyChange).toHaveBeenCalledWith(false);
    expect(onDirtyChange).not.toHaveBeenCalledWith(true);
  });

  it("reports dirty on an edit and clean again after save", async () => {
    const onDirtyChange = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
        onDirtyChange={onDirtyChange}
      />,
    );
    await waitFor(() => {
      expect(screen.getAllByText("Quiz 1").length).toBeGreaterThan(0);
    });

    renameInteraction("Renamed");
    await waitFor(() => expect(lastDirty(onDirtyChange)).toBe(true));

    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    await waitFor(() => expect(lastDirty(onDirtyChange)).toBe(false));
  });

  it("reports dirty while an unmaterialized pending hook exists", async () => {
    const onDirtyChange = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
        onDirtyChange={onDirtyChange}
      />,
    );
    expect(lastDirty(onDirtyChange)).toBe(false);

    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    await waitFor(() => expect(lastDirty(onDirtyChange)).toBe(true));
  });

  it("resets to clean when a different document is loaded", async () => {
    const onDirtyChange = vi.fn();
    const props = {
      contentTypeRegistry: makeRegistry(),
      onUpload: vi.fn(async () => "x"),
      onSave: vi.fn(),
      onDirtyChange,
    };
    const { rerender } = render(
      <InterlaceEditor {...props} document={makeDocument()} />,
    );
    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    await waitFor(() => expect(lastDirty(onDirtyChange)).toBe(true));

    rerender(<InterlaceEditor {...props} document={makePopulatedDocument()} />);
    await waitFor(() => expect(lastDirty(onDirtyChange)).toBe(false));
  });

  describe("design refresh", () => {
    it("keeps several draft hooks instead of replacing the previous one", async () => {
      render(
        <InterlaceEditor
          contentTypeRegistry={makeRegistry()}
          document={makeDocument()}
          onUpload={vi.fn(async () => "x")}
          onSave={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
      fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
      fireEvent.click(screen.getByTestId("inspector-panel-type-non-blocking"));

      await waitFor(() => {
        const ids = new Set(
          // The docked-anchor preview on the video is not an interaction.
          [
            ...document.querySelectorAll(
              '[data-content-id]:not([data-testid="interlace-anchor"])',
            ),
          ].map((el) => el.getAttribute("data-content-id")),
        );
        expect(ids.size).toBe(2);
        expect(
          document.querySelectorAll(
            '[data-testid="timeline-keyframe"][data-hook-type="non-blocking"]',
          ),
        ).toHaveLength(1);
      });
      expect(screen.getByTestId("interlace-editor-status")).toHaveTextContent(
        "2 need attention",
      );
    });

    it("blocks save on content type validation and marks the interaction", () => {
      const registry = new ContentTypeRegistry();
      registry.register({
        ...makeQuizContentType(),
        validate: (data: { question: string }) =>
          data.question.trim() ? [] : ["Question 1 needs text"],
      });
      const onSave = vi.fn();
      const doc = makePopulatedDocument();
      doc.items[0]!.content.data = {
        question: "",
        options: [],
        correctIndex: 0,
      };
      render(
        <InterlaceEditor
          contentTypeRegistry={registry}
          document={doc}
          onUpload={vi.fn(async () => "x")}
          onSave={onSave}
        />,
      );

      fireEvent.click(screen.getByTestId("interlace-editor-save"));

      expect(onSave).not.toHaveBeenCalled();
      expect(
        screen.getByTestId("interactions-panel-save-blocked"),
      ).toBeInTheDocument();
      expect(screen.queryByTestId("interaction-c1-attention")).toBeNull();
      expect(
        screen.getByTestId("interactions-panel-save-blocked"),
      ).toHaveTextContent("Question 1 needs text");
      expect(screen.queryByRole("button", { name: /Go to/ })).toBeNull();
      // The interaction's name in the banner opens it.
      fireEvent.click(screen.getByTestId("interactions-panel-issue-c1"));
      expect(screen.getByTestId("inspector-panel")).toBeInTheDocument();
    });

    it("shows readable content type names from the registry", () => {
      const registry = new ContentTypeRegistry();
      registry.register({
        ...makeQuizContentType(),
        getDisplayName: () => "Quiz",
        getDescription: () => "Check understanding",
      });
      render(
        <InterlaceEditor
          contentTypeRegistry={registry}
          document={makeDocument()}
          onUpload={vi.fn(async () => "x")}
          onSave={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByTestId("keyframe-timeline-add"));

      expect(screen.getByRole("radio", { name: /Quiz/ })).toBeInTheDocument();
      expect(screen.getByText("Check understanding")).toBeInTheDocument();
    });

    it("switches a hook between blocking and non-blocking", async () => {
      const onSave = vi.fn();
      render(
        <InterlaceEditor
          contentTypeRegistry={makeRegistry()}
          document={makePopulatedDocument()}
          onUpload={vi.fn(async () => "x")}
          onSave={onSave}
        />,
      );

      fireEvent.click(await screen.findByTestId("timeline-keyframe"));
      fireEvent.click(screen.getByRole("radio", { name: /Non-blocking/ }));
      fireEvent.click(screen.getByTestId("interlace-editor-save"));

      const hook = onSave.mock.calls.at(-1)?.[0]?.items?.[0]?.hook;
      expect(hook).toMatchObject({
        type: "non-blocking",
        start: 10,
        placement: { x: 30, y: 40, width: 20, height: 20 },
      });
    });

    it("applies the theme as CSS variables on the root", () => {
      const { container } = render(
        <InterlaceEditor
          contentTypeRegistry={makeRegistry()}
          document={makeDocument()}
          onUpload={vi.fn(async () => "x")}
          onSave={vi.fn()}
          theme={{ accentColor: "#6f42c1", radius: 0 }}
          className="host-editor"
        />,
      );

      const root = container.querySelector(".interlace-editor") as HTMLElement;
      expect(root).toHaveClass("host-editor");
      expect(root.style.getPropertyValue("--interlace-accent")).toBe("#6f42c1");
      expect(root.style.getPropertyValue("--interlace-radius")).toBe("0px");
    });

    it("keeps a renamed title when the content is edited afterwards", async () => {
      const tracked = makeTrackedQuizType();
      const registry = new ContentTypeRegistry();
      registry.register(tracked.contentType);
      const onSave = vi.fn();
      render(
        <InterlaceEditor
          contentTypeRegistry={registry}
          document={makePopulatedDocument()}
          onUpload={vi.fn(async () => "x")}
          onSave={onSave}
        />,
      );

      fireEvent.click(await screen.findByTestId("timeline-keyframe"));
      renameInteraction("Renamed");
      // The content editor was not re-rendered by the rename, so it still
      // holds the callback it was first given.
      const question = document.querySelector(
        ".quiz-question",
      ) as HTMLInputElement;
      question.value = "Edited";
      fireEvent.input(question);

      fireEvent.click(screen.getByTestId("interlace-editor-save"));
      const item = onSave.mock.calls.at(-1)?.[0]?.items?.[0];
      expect(item?.title).toBe("Renamed");
      expect(item?.content?.data).toMatchObject({ question: "Edited" });
    });

    it("formats the duration as minutes and seconds", () => {
      render(
        <InterlaceEditor
          contentTypeRegistry={makeRegistry()}
          document={makeDocument()}
          onUpload={vi.fn(async () => "x")}
          onSave={vi.fn()}
        />,
      );
      expect(
        screen.getByTestId("interlace-editor-video-duration"),
      ).toHaveTextContent("Duration 1:00");
    });
  });
});

describe("InterlaceEditor interactions list and defaults", () => {
  function makeNamedRegistry(): ContentTypeRegistry {
    const registry = new ContentTypeRegistry();
    registry.register({
      ...makeQuizContentType(),
      getDisplayName: () => "Quiz",
      getDefaultTitle: () => "Spot Check",
    });
    registry.register({
      getId: () => "poll",
      getVersion: () => 1,
      getMaximumScore: () => undefined,
      getDisplayName: () => "Poll",
      getDefaultTitle: () => "Audience Poll",
      renderEditor: () => {},
      renderPlayback: () => {},
    });
    return registry;
  }

  function quizItem(
    id: string,
    title: string,
    timestamp: number,
    contentTypeId = "quiz-editor",
  ): SerializedInteractiveMediaDocument["items"][number] {
    return {
      id,
      title,
      hook: {
        type: "blocking",
        timestamp,
        placement: { x: 50, y: 50, width: 20, height: 20 },
      },
      content: {
        contentTypeId,
        version: 1,
        data: { question: "Q", options: ["a", "b"], correctIndex: 0 },
      },
    };
  }

  /** Stubs the authoring video's playhead and notifies the editor. */
  async function setPlayhead(container: HTMLElement, seconds: number) {
    const video = await waitFor(() => {
      const v = container.querySelector(
        '[data-testid="interlace-editor-preview-video"]',
      ) as HTMLVideoElement | null;
      if (!v) throw new Error("expected preview video");
      return v;
    });
    Object.defineProperty(video, "currentTime", {
      configurable: true,
      get: () => seconds,
      set: vi.fn(),
    });
    video.pause = vi.fn();
    fireEvent.timeUpdate(video);
    return video;
  }

  function lastSaved(onSave: ReturnType<typeof vi.fn>) {
    return onSave.mock.calls.at(-1)?.[0] as SerializedInteractiveMediaDocument;
  }

  it("headings say Timeline and Interactions", () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByText("Timeline")).toBeInTheDocument();
    expect(screen.getByTestId("interactions-panel")).toHaveAccessibleName(
      "Interactions",
    );
    expect(
      screen.getByRole("button", { name: "Add interaction" }),
    ).toBeInTheDocument();
  });

  it("lists interactions sorted by time with time badges and type labels", () => {
    const doc = makeDocument({
      items: [
        quizItem("late", "Late", 65),
        {
          ...quizItem("range", "Range", 20),
          hook: {
            type: "non-blocking",
            start: 20,
            end: 35,
            placement: { x: 50, y: 50, width: 20, height: 20 },
            revealBehavior: "click",
          },
        },
        quizItem("early", "Early", 5),
      ],
    });
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={doc}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    const titles = screen
      .getAllByTestId(/^interaction-.+-title$/)
      .map((el) => el.textContent);
    expect(titles).toEqual(["Early", "Range", "Late"]);
    expect(screen.getByTestId("interaction-early-time")).toHaveTextContent(
      "0:05",
    );
    expect(screen.getByTestId("interaction-range-time")).toHaveTextContent(
      /^0:20$/,
    );
    expect(screen.getByTestId("interaction-late-time")).toHaveTextContent(
      "1:05",
    );
    expect(screen.getByTestId("interaction-early-header")).toHaveTextContent(
      "Pauses video",
    );
    expect(screen.getByTestId("interaction-range-header")).toHaveTextContent(
      "Overlay",
    );
    // Nothing is selected yet: every row is collapsed.
    expect(screen.queryByTestId("inspector-panel")).toBeNull();
  });

  it("expanding a row selects the interaction; collapsing it deselects", async () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    const header = screen.getByTestId("interaction-c1-header");
    fireEvent.click(header);
    expect(header).toHaveAttribute("aria-expanded", "true");
    const body = screen.getByTestId("interaction-c1-body");
    expect(within(body).getByTestId("inspector-panel")).toBeInTheDocument();
    // Embedded: no heading or title input inside the row.
    expect(within(body).queryByText("Interaction details")).toBeNull();
    expect(within(body).queryByTestId("inspector-panel-title")).toBeNull();
    // Timeline edits show up in the row's time badge.
    fireEvent.keyDown(screen.getByTestId("timeline-keyframe"), {
      key: "ArrowRight",
    });
    expect(screen.getByTestId("interaction-c1-time")).toHaveTextContent("0:11");

    fireEvent.click(header);
    expect(header).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("interaction-c1-body")).toBeNull();
  });

  it("renames an interaction from its row heading; Escape cancels", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );
    fireEvent.click(screen.getByTestId("interaction-c1-rename"));
    let input = screen.getByTestId("interaction-c1-title-input");
    expect(input).toHaveValue("Quiz 1");
    fireEvent.change(input, { target: { value: "Ignored" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.getByTestId("interaction-c1-title")).toHaveTextContent(
      "Quiz 1",
    );
    // Renaming does not toggle the row.
    expect(screen.queryByTestId("inspector-panel")).toBeNull();

    fireEvent.click(screen.getByTestId("interaction-c1-rename"));
    input = screen.getByTestId("interaction-c1-title-input");
    fireEvent.change(input, { target: { value: "Warm-up" } });
    fireEvent.blur(input);
    expect(screen.getByTestId("interaction-c1-title")).toHaveTextContent(
      "Warm-up",
    );
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    expect(lastSaved(onSave).items[0]?.title).toBe("Warm-up");
  });

  it("shows the list beside the video in the wide layout, ignoring hideEmptyInspector", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private readonly callback: (entries: unknown[]) => void) {}
        observe(target: Element) {
          this.callback([{ target, contentRect: { width: 1400 } }]);
        }
        disconnect() {}
      },
    );
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
        hideEmptyInspector
      />,
    );
    const wide = screen.getByTestId("interlace-editor-layout-wide");
    expect(wide.children).toHaveLength(2);
    expect(wide.children[1]).toContainElement(
      screen.getByTestId("interactions-panel"),
    );
    expect(screen.getByTestId("interactions-panel-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("interlace-editor-no-hook")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("names an interaction after its type when the type is chosen", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeNamedRegistry()}
        document={makeDocument({
          items: [
            quizItem("q3", "Quiz 3", 10),
            quizItem("custom", "Recap", 20),
            quizItem("p1", "Quiz 7", 30, "poll"),
          ],
        })}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );
    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    // Untitled until a type is chosen.
    expect(screen.getAllByText("Untitled interaction").length).toBeGreaterThan(
      0,
    );
    fireEvent.click(screen.getByRole("radio", { name: /Quiz/ }));
    // The type's default title plus the interaction's time.
    await waitFor(() => {
      expect(screen.getAllByText("Spot Check 0:00").length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    expect(onSave).toHaveBeenCalled();
    expect(lastSaved(onSave).items.map((item) => item.title)).toContain(
      "Spot Check 0:00",
    );
  });

  it("never reuses an id already used by a loaded interaction", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeNamedRegistry()}
        document={makeDocument({
          items: [quizItem("hook-1", "A", 10), quizItem("hook-2", "B", 20)],
        })}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );
    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    fireEvent.click(screen.getByRole("radio", { name: /Quiz/ }));
    await waitFor(() => {
      expect(screen.getAllByTestId(/^interaction-.+-row$/)).toHaveLength(3);
    });
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const ids = lastSaved(onSave).items.map((item) => item.id);
    expect(new Set(ids).size).toBe(3);
  });

  it("uses each type's own default title", async () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeNamedRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    fireEvent.click(screen.getByRole("radio", { name: /Poll/ }));
    await waitFor(() => {
      expect(screen.getByTestId(/^interaction-.+-title$/)).toHaveTextContent(
        "Audience Poll 0:00",
      );
    });
  });

  it("a default title follows the interaction's time; a custom one stays", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeNamedRegistry()}
        document={makeDocument({
          items: [
            quizItem("q1", "Spot Check 0:10", 10),
            quizItem("custom", "Recap", 20),
          ],
        })}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );
    fireEvent.click(screen.getByTestId("interaction-q1-header"));
    commitTime("inspector-panel-timestamp", "0:45");
    await waitFor(() => {
      expect(screen.getByTestId("interaction-q1-title")).toHaveTextContent(
        "Spot Check 0:45",
      );
    });
    fireEvent.click(screen.getByTestId("interaction-custom-header"));
    commitTime("inspector-panel-timestamp", "0:50");
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const items = lastSaved(onSave).items;
    expect(items.find((item) => item.id === "custom")?.title).toBe("Recap");
  });

  it("changing type renames a default title and keeps a custom one", async () => {
    const onSave = vi.fn();
    render(
      <InterlaceEditor
        contentTypeRegistry={makeNamedRegistry()}
        document={makeDocument({
          items: [
            quizItem("q1", "Quiz 1", 10),
            quizItem("q2", "Quiz 2", 20),
            quizItem("custom", "Recap", 30),
          ],
        })}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );
    fireEvent.click(screen.getByTestId("interaction-q2-header"));
    fireEvent.click(screen.getByTestId("inspector-panel-change-type"));
    fireEvent.click(screen.getByRole("radio", { name: /Poll/ }));
    await waitFor(() => {
      expect(screen.getByTestId("interaction-q2-title")).toHaveTextContent(
        "Audience Poll 0:20",
      );
    });

    fireEvent.click(screen.getByTestId("interaction-custom-header"));
    fireEvent.click(screen.getByTestId("inspector-panel-change-type"));
    fireEvent.click(screen.getByRole("radio", { name: /Poll/ }));
    await waitFor(() => {
      expect(screen.getByTestId("interaction-custom-header")).toHaveTextContent(
        "Recap",
      );
    });

    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const items = lastSaved(onSave).items;
    expect(items.find((item) => item.id === "q2")).toMatchObject({
      title: "Audience Poll 0:20",
      content: { contentTypeId: "poll" },
    });
    expect(items.find((item) => item.id === "custom")).toMatchObject({
      title: "Recap",
      content: { contentTypeId: "poll" },
    });
  });

  it("creates new interactions at the playhead rounded to whole seconds", async () => {
    const onSave = vi.fn();
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );
    await setPlayhead(container, 12.6);
    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    fireEvent.click(screen.getByRole("radio", { name: "quiz-editor" }));
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    expect(lastSaved(onSave).items[0]?.hook).toMatchObject({
      type: "blocking",
      timestamp: 13,
    });
  });

  it("rounds the default non-blocking range", async () => {
    const onSave = vi.fn();
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makeDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={onSave}
      />,
    );
    await setPlayhead(container, 20.4);
    fireEvent.click(screen.getByTestId("keyframe-timeline-add"));
    fireEvent.click(screen.getByTestId("inspector-panel-type-non-blocking"));
    fireEvent.click(screen.getByRole("radio", { name: "quiz-editor" }));
    fireEvent.click(screen.getByTestId("interlace-editor-save"));
    const hook = lastSaved(onSave).items[0]?.hook as {
      start: number;
      end: number;
    };
    expect(Number.isInteger(hook.start)).toBe(true);
    expect(Number.isInteger(hook.end)).toBe(true);
    expect(hook.start).toBe(20);
    expect(hook.end).toBe(30);
  });

  it("shows the selected interaction's title in the placement box", async () => {
    render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("interaction-c1-header"));
    const rect = await screen.findByTestId("placement-editor-rect");
    expect(rect).toHaveTextContent("Quiz 1");
    expect(screen.queryByTestId("placement-editor-handle-se")).toBeNull();
  });

  it("the Preview button starts one second before the playhead", async () => {
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    await setPlayhead(container, 42);
    fireEvent.click(screen.getByTestId("interlace-editor-open-preview"));
    expect(
      await screen.findByTestId("preview-modal-starts-at"),
    ).toHaveTextContent("Starting at 0:41");
    expect(screen.getByTestId("preview-modal-from-start")).toHaveTextContent(
      "Watch from start",
    );
  });

  it("the preview starts at 0 when the playhead is under a second in", async () => {
    const { container } = render(
      <InterlaceEditor
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    await setPlayhead(container, 0.5);
    fireEvent.click(screen.getByTestId("interlace-editor-open-preview"));
    await screen.findByTestId("preview-modal");
    expect(screen.queryByTestId("preview-modal-starts-at")).toBeNull();
    expect(screen.queryByTestId("preview-modal-from-start")).toBeNull();
  });

  it("openPreview() follows the playhead; openPreview({ fromStart: true }) starts at 0", async () => {
    const ref = createRef<InterlaceEditorHandle>();
    const { container } = render(
      <InterlaceEditor
        ref={ref}
        contentTypeRegistry={makeRegistry()}
        document={makePopulatedDocument()}
        onUpload={vi.fn(async () => "x")}
        onSave={vi.fn()}
      />,
    );
    await setPlayhead(container, 30);
    act(() => {
      expect(ref.current!.openPreview()).toBe(true);
    });
    expect(screen.getByTestId("preview-modal-starts-at")).toHaveTextContent(
      "Starting at 0:29",
    );
    fireEvent.click(screen.getByTestId("preview-modal-close"));

    act(() => {
      expect(ref.current!.openPreview({ fromStart: true })).toBe(true);
    });
    expect(screen.getByTestId("preview-modal")).toBeInTheDocument();
    expect(screen.queryByTestId("preview-modal-starts-at")).toBeNull();
  });
});
