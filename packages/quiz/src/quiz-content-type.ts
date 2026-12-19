import { ContentType } from "@interlacejs/core";
import { QuizEditorType, unmountQuizEditor } from "./quiz-editor";
import { renderQuizPlayback, unmountQuizPlayback } from "./quiz-player";
import type { QuizData } from "./schema";
import { getQuizAuthoringIssues } from "./validate";

/**
 * Built-in Quiz content type for Interlace. Authors the canonical
 * {@link QuizData} shape with rich media and plays it back with immediate
 * scoring. Registered id is `quiz-editor` — the id the editor's built-in
 * quiz type authors with — so authored documents resolve without extra
 * registry wiring.
 */
export const QuizContentType: ContentType<QuizData> = {
  getId: () => "quiz-editor",
  getVersion: () => 1,
  getDisplayName: () => "Quiz",
  getDescription: () =>
    "Pauses video for learner to answer a comprehension question.",
  getDefaultTitle: () => "Spot Check",

  validate(data: QuizData): string[] {
    return getQuizAuthoringIssues(data);
  },

  getMaximumScore(data): number | undefined {
    return data.questions.length;
  },

  async preload(): Promise<void> {
    // No preload needed for quiz content.
  },

  renderEditor(
    container: HTMLElement,
    data: QuizData,
    onChange: (newData: QuizData) => void,
  ): void {
    QuizEditorType.renderEditor(container, data, onChange);
  },

  updateEditor(
    container: HTMLElement,
    data: QuizData,
    onChange: (newData: QuizData) => void,
  ): void {
    QuizEditorType.updateEditor?.(container, data, onChange);
  },

  getSkipLabel(data: QuizData): string {
    // With several questions, Skip in the header skips the whole quiz;
    // "Skip question" in the footer skips one.
    return data.questions.length > 1 ? "Skip quiz" : "Skip";
  },

  renderPlayback(
    container: HTMLElement,
    data: QuizData,
    callbacks: { onComplete(score?: number): void; allowSkip?: boolean },
  ): void {
    renderQuizPlayback(container, data, callbacks);
  },

  unmountPlayback(container: HTMLElement): void {
    unmountQuizPlayback(container);
  },

  unmount(container: HTMLElement): void {
    unmountQuizEditor(container);
  },
};
