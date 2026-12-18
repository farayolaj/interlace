import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import { ContentTypeEditorSlot } from "../components/content-type-editor-slot";
import { ContentTypeRegistry } from "@interlacejs/core";
import { QuizEditor } from "./quiz-editor";
import type { QuizData } from "./quiz-editor";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/**
 * The QuizEditor tests mount directly through `ContentTypeEditorSlot` —
 * which is exactly how the editor composes the content type in production.
 * The editor authors the canonical multi-question shape; every emitted edit
 * is canonical.
 */

function mountQuizEditor({
  data,
  onChange,
}: {
  data: QuizData;
  onChange?: Mock<(next: QuizData) => void>;
}) {
  const registry = new ContentTypeRegistry();
  registry.register(QuizEditor);
  const handleChange: Mock<(next: QuizData) => void> =
    onChange ?? vi.fn<(next: QuizData) => void>();
  const result = render(
    <ContentTypeEditorSlot<QuizData>
      contentTypeId="quiz-editor"
      isOpen={true}
      onClose={vi.fn()}
      registry={registry}
      data={data}
      onChange={handleChange}
    />,
  );
  return { ...result, onChange: handleChange };
}

function lastEmitted(onChange: Mock<(next: QuizData) => void>): QuizData {
  const call = onChange.mock.calls[onChange.mock.calls.length - 1];
  if (!call) throw new Error("expected at least one onChange call");
  return call[0];
}

/** Which option rows show the "Correct answer" badge. */
function badgesShown(container: HTMLElement): boolean[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(".quiz-option-correct-badge"),
  ).map((badge) => badge.style.display !== "none");
}

function optionValues(container: HTMLElement): string[] {
  return Array.from(
    container.querySelectorAll<HTMLInputElement>(".quiz-option-text"),
  ).map((input) => input.value);
}

describe("QuizEditor", () => {
  it("mounts the question input, answers, and the correct-answer badge on the first answer", () => {
    const { container } = mountQuizEditor({
      data: {
        questions: [
          {
            id: "q-0",
            text: "What?",
            options: [
              { id: "opt-0", text: "a" },
              { id: "opt-1", text: "b" },
            ],
            correctOptionId: "opt-0",
          },
        ],
      },
    });

    const editor = container.querySelector(".quiz-editor");
    if (!editor) throw new Error("expected quiz editor root");
    const question = editor.querySelector(".quiz-question");
    if (!(question instanceof HTMLInputElement)) {
      throw new Error("expected question input");
    }
    expect(question.value).toBe("What?");
    // One option text input per option (media inputs are separate).
    const optionTexts = editor.querySelectorAll(".quiz-option-text");
    expect(optionTexts.length).toBe(2);
    // No correct-answer radios: the first option is always the answer.
    expect(editor.querySelector(".quiz-option-correct")).toBeNull();
    expect(badgesShown(container)).toEqual([true, false]);
  });

  it("says options are shuffled in the options hint", () => {
    const { container } = mountQuizEditor({
      data: {
        questions: [
          {
            id: "q-0",
            text: "Q",
            options: [
              { id: "opt-0", text: "a" },
              { id: "opt-1", text: "b" },
            ],
            correctOptionId: "opt-0",
          },
        ],
      },
    });
    expect(container.querySelector(".quiz-shuffle-notice")).toBeNull();
    expect(
      container.querySelector(".quiz-options-hint")?.textContent,
    ).toContain("Options are shuffled");
  });

  it("reports question edits through onChange with canonical emission", () => {
    const { container, onChange } = mountQuizEditor({
      data: {
        questions: [
          {
            id: "q-0",
            text: "",
            options: [
              { id: "opt-0", text: "a" },
              { id: "opt-1", text: "b" },
            ],
            correctOptionId: "opt-0",
          },
        ],
      },
    });
    const question = container.querySelector(
      ".quiz-question",
    ) as HTMLInputElement | null;
    if (!question) throw new Error("expected question input");
    question.focus();
    fireEvent.input(question, { target: { value: "Hello" } });
    expect(onChange).toHaveBeenCalled();
    const lastCall = onChange.mock.calls[onChange.mock.calls.length - 1];
    expect(lastCall?.[0]).toMatchObject({
      questions: [{ text: "Hello" }],
    });
  });

  it("keeps focus in the question input across keystrokes", () => {
    const { container } = mountQuizEditor({
      data: {
        questions: [
          {
            id: "q-0",
            text: "",
            options: [
              { id: "opt-0", text: "a" },
              { id: "opt-1", text: "b" },
            ],
            correctOptionId: "opt-0",
          },
        ],
      },
    });
    const question = container.querySelector(
      ".quiz-question",
    ) as HTMLInputElement | null;
    if (!question) throw new Error("expected question input");
    question.focus();
    fireEvent.input(question, { target: { value: "H" } });
    fireEvent.input(question, { target: { value: "He" } });
    fireEvent.input(question, { target: { value: "Hel" } });
    expect(document.activeElement).toBe(question);
  });

  it("moves a saved answer elsewhere to the front on load without emitting", () => {
    const { container, onChange } = mountQuizEditor({
      data: {
        questions: [
          {
            id: "q-0",
            text: "Q",
            options: [
              { id: "opt-0", text: "a" },
              { id: "opt-1", text: "b" },
            ],
            correctOptionId: "opt-1",
          },
        ],
      },
    });
    expect(optionValues(container)).toEqual(["b", "a"]);
    expect(badgesShown(container)).toEqual([true, false]);
    expect(onChange).not.toHaveBeenCalled();

    const question = container.querySelector(
      ".quiz-question",
    ) as HTMLInputElement | null;
    if (!question) throw new Error("expected question input");
    fireEvent.input(question, { target: { value: "Edited" } });

    const data = lastEmitted(onChange);
    expect(data.questions[0]?.text).toBe("Edited");
    expect(data.questions[0]?.options).toEqual([
      { id: "opt-1", text: "b" },
      { id: "opt-0", text: "a" },
    ]);
    expect(data.questions[0]?.correctOptionId).toBe("opt-1");
  });

  it("adds a new option via the Add option button with a generated id", () => {
    const { container, onChange } = mountQuizEditor({
      data: {
        questions: [
          {
            id: "q-0",
            text: "Q",
            options: [
              { id: "opt-0", text: "a" },
              { id: "opt-1", text: "b" },
            ],
            correctOptionId: "opt-0",
          },
        ],
      },
    });
    const editor = container.querySelector(".quiz-editor");
    if (!editor) throw new Error("expected quiz editor root");
    const add = editor.querySelector<HTMLButtonElement>(".quiz-add-option");
    if (!add) throw new Error("expected Add option button");
    expect(add.textContent).toContain("Add option");
    fireEvent.click(add);
    expect(onChange).toHaveBeenCalled();
    const data = lastEmitted(onChange);
    expect(data.questions[0]?.options).toEqual([
      { id: "opt-0", text: "a" },
      { id: "opt-1", text: "b" },
      { id: "opt-2", text: "" },
    ]);
    expect(data.questions[0]?.correctOptionId).toBe("opt-0");
  });

  it("removing another option keeps the first as the answer", async () => {
    const { container, onChange } = mountQuizEditor({
      data: {
        questions: [
          {
            id: "q-0",
            text: "Q",
            options: [
              { id: "opt-0", text: "a" },
              { id: "opt-1", text: "b" },
              { id: "opt-2", text: "c" },
            ],
            correctOptionId: "opt-0",
          },
        ],
      },
    });
    const editor = container.querySelector(".quiz-editor");
    if (!editor) throw new Error("expected quiz editor root");
    const removeButtons = Array.from(
      editor.querySelectorAll(".quiz-option-remove"),
    );
    if (!removeButtons[2]) throw new Error("expected remove buttons");
    fireEvent.click(removeButtons[2]);

    await waitFor(() => {
      const data = lastEmitted(onChange);
      expect(data.questions[0]?.options.map((o) => o.id)).toEqual([
        "opt-0",
        "opt-1",
      ]);
      expect(data.questions[0]?.correctOptionId).toBe("opt-0");
    });
  });

  it("removing the first option makes the next one the answer", async () => {
    const { container, onChange } = mountQuizEditor({
      data: {
        questions: [
          {
            id: "q-0",
            text: "Q",
            options: [
              { id: "opt-0", text: "a" },
              { id: "opt-1", text: "b" },
              { id: "opt-2", text: "c" },
            ],
            correctOptionId: "opt-0",
          },
        ],
      },
    });
    const editor = container.querySelector(".quiz-editor");
    if (!editor) throw new Error("expected quiz editor root");
    const removeButtons = Array.from(
      editor.querySelectorAll(".quiz-option-remove"),
    );
    if (!removeButtons[0]) throw new Error("expected remove buttons");
    fireEvent.click(removeButtons[0]);

    await waitFor(() => {
      const data = lastEmitted(onChange);
      expect(data.questions[0]?.options.map((o) => o.text)).toEqual(["b", "c"]);
      expect(data.questions[0]?.correctOptionId).toBe("opt-1");
    });
  });

  it("returns getMaximumScore() = the question count", () => {
    expect(
      QuizEditor.getMaximumScore({
        questions: [
          { id: "q-0", text: "", options: [], correctOptionId: null },
        ],
      }),
    ).toBe(1);
  });
});
