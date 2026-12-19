# @interlace/quiz

## 0.6.0

### Minor Changes

- 0745efc: Viewer review follow-ups:
  - Docked anchors pulse twice after sliding in, to draw the eye (skipped under reduced motion).
  - The completion surface continues by itself after 5 seconds; Continue counts down with a draining bar. `autoContinueSeconds` on BlockingOverlay changes it (0 turns it off).
  - Skipping in multi-question quizzes: the header button reads "Skip quiz", and each unanswered question offers "Skip question" beside Next (it stays unanswered and earns no point). New `PlaybackCallbacks.allowSkip` and optional `ContentType.getSkipLabel(data)`.
  - Editor preview: the "Preview" title sets its own colour, so host heading styles can't dim it.

### Patch Changes

- Updated dependencies [0745efc]
  - @interlacejs/core@0.7.0

## 0.5.0

### Minor Changes

- 0c6cdd5: Docked anchors and an editor review pass.
  - Non-blocking interactions show as an anchor docked to the bottom of the video, or to its left or right half (the video shrinks to the other half). It slides in at the start time and stays until the viewer opens it or closes it with ×. New `dock` hook field, `controller.dismissAnchor()`, and `onAnchorDismiss`/`adapter` props on `OverlayLayer`.
  - Opened anchor content shows where the anchor was docked, inside the player: a side dock fills that half beside the shrunk video (the split holds while it's open), a bottom dock shows a card over the video. New `dock` prop on `BlockingOverlay` and `openContentId` on `OverlayLayer`; without `dock` the overlay still covers the page (blocking content).
  - Motion: a bottom-docked card fades and lifts in over a fading dim; a closed or opened anchor slides back out to its edge; Skip and Continue play the content's exit before the video resumes. All of it is skipped under reduced motion.
  - Skip is a quiet outlined button (it was solid red), and fades out once the content is completed.
  - Editor: overlays have a start time and an anchor position (Bottom / Left half / Right half) instead of a range and X/Y; "Interaction type" label; no "needs attention" box or row tag (a blocked Save lists the problems); default titles from the type plus the time (`ContentType.getDefaultTitle`, e.g. "Spot Check 1:04"), which follow the interaction when it moves; timeline labels truncate with the full title on hover, and selected interactions stand out; duration label drops the fraction like the player's own controls; bold titles and primary actions, semibold labels; `belowVideo` slot.
  - Quiz: no shuffle notice box; the options hint says "Options are shuffled. Type correct answer as first option."; description "Pauses video for learner to answer a comprehension question." and default title "Spot Check".

### Patch Changes

- Updated dependencies [0c6cdd5]
  - @interlacejs/core@0.6.0

## 0.4.0

### Minor Changes

- 299c02b: Team review changes. Re-watching keeps earlier completions
  (`previouslyCompletedIds`, Skip on interactions finished before); anchors
  have a fixed size and a shared look that stands out on any video, with a
  hover label for long titles and a short pulse; quiz options are shuffled
  and the first option is the correct answer; the editor gets a permanent
  Interactions list, mm:ss times, an Advanced section, default names and a
  preview that starts near the playhead. `hideEmptyInspector` is deprecated.

### Patch Changes

- Updated dependencies [299c02b]
  - @interlacejs/core@0.5.0

## 0.3.1

### Patch Changes

- Updated dependencies [03acfe9]
  - @interlacejs/core@0.4.0

## 0.3.0

### Minor Changes

- 76841ce: - Editor: while the video plays, the timeline scrolls to keep the playhead in view.
  - Quiz: a new image picker. Drag an image in or browse (the main way), or use a URL instead. Uploads are stored in the quiz as data URLs, so no image hosting is needed; large images are scaled to fit 1280px and re-encoded. An added image shows as a thumbnail beside its alt text, with Replace and Remove.

## 0.2.2

### Patch Changes

- Updated dependencies [c7fa8c1]
  - @interlacejs/core@0.3.0

## 0.2.1

### Patch Changes

- b70cd40: The quiz editor calls the choices "Options" instead of "Answers": the section heading, "Option N" labels, "+ Add option", and the related validation messages (e.g. "Question 1, option 2 needs text"). The section's classes are now `quiz-options-heading` and `quiz-options-hint`.

## 0.2.0

### Minor Changes

- 8aabf79: Editor design refresh and library-wide theming.
  - **Theming:** colours, fonts and corner radius in the editor, player and quiz now come from `--interlace-*` CSS variables. Hosts can set them in CSS, pass the typed `theme` prop (now on `InteractiveVideoPlayer` too, and applied to every surface rather than just the frame and Save button), or override the stable `interlace-*` classes. Core exports the shared tokens, `InterlaceTheme`, `themeToCssVariables` and `ensureInterlaceStyles`.
  - **Content type contract:** optional `getDisplayName`, `getDescription` and `validate`. The quiz implements all three.
  - **Editor:**
    - Unfinished hooks are kept as drafts, no longer replaced by the next new hook.
    - Save is blocked, with a linked list of problems, while any hook has no title, no content type or invalid content.
    - Hook details sits beside the video on wide screens.
    - The content type picker shows readable names and descriptions.
    - Hooks can switch between blocking and non-blocking.
    - Clearer button hierarchy, labels above fields and 32px minimum targets.
    - The timeline has no duplicate Play button, its labels don't overlap or clip, and hooks needing attention are flagged.
    - Fixed content edits overwriting a just-renamed hook's title.
  - **Quiz editor:**
    - The correct answer is a radio on each answer, and answers are labelled.
    - Images are tucked behind "Add image".
    - Row actions are quiet, and errors show inline once a field is touched.
    - New questions start with two answers.

### Patch Changes

- Updated dependencies [f0a2ccf]
- Updated dependencies [8aabf79]
  - @interlacejs/core@0.2.0

## 0.1.3

### Patch Changes

- Fix published package entry points: the `exports` map pointed at `./src/index.ts`, which is not included in the published tarball (only `dist/` ships), breaking resolution in strict resolvers like Vite. The `exports` map now points at the built `dist` files with proper `types`/`import`/`require` conditions, and the `module` field no longer references a non-existent `dist/index.mjs`.
- Updated dependencies
  - @interlacejs/core@0.1.3

## 0.1.1

### Patch Changes

- Add per-package READMEs so every published npm page documents its install, its API surface, and where the full walkthrough lives.
- Updated dependencies
  - @interlacejs/core@0.1.1

## 0.1.0

### Minor Changes

- 809667c: The quiz content type now uses ONE canonical data format: `QuizData = { questions: QuizQuestionSpec[] }`, where each spec carries an `id`, `text`, optional `media`, `options` (option objects with ids), and `correctOptionId`. The legacy flat format (`question`/`options`/`correctIndex`) and all old→new transformation plumbing (`normalizeQuizData`, `RawQuizData`) were removed — every authored document is canonical multi-question. Scoring is one point per correctly answered question: `getMaximumScore(data)` is the question count and playback reports `onComplete(correctCount)` once on the final question. Authoring gains a question list with add/remove and per-question editing; playback shows one question at a time with a "Question i of n" indicator, per-question reveal/lock, and explicit Previous/Next navigation. Version stays 1.

### Patch Changes

- Updated dependencies [c2405af]
- Updated dependencies [bfccabf]
  - @interlace/core@0.1.0
