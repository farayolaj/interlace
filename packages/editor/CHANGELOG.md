# @interlace/editor

## 1.11.1

### Patch Changes

- 0745efc: Viewer review follow-ups:
  - Docked anchors pulse twice after sliding in, to draw the eye (skipped under reduced motion).
  - The completion surface continues by itself after 5 seconds; Continue counts down with a draining bar. `autoContinueSeconds` on BlockingOverlay changes it (0 turns it off).
  - Skipping in multi-question quizzes: the header button reads "Skip quiz", and each unanswered question offers "Skip question" beside Next (it stays unanswered and earns no point). New `PlaybackCallbacks.allowSkip` and optional `ContentType.getSkipLabel(data)`.
  - Editor preview: the "Preview" title sets its own colour, so host heading styles can't dim it.

- Updated dependencies [0745efc]
  - @interlacejs/core@0.7.0
  - @interlacejs/player@0.7.0
  - @interlacejs/quiz@0.6.0
  - @interlacejs/native-adapter@0.0.10

## 1.11.0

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
  - @interlacejs/player@0.6.0
  - @interlacejs/quiz@0.5.0
  - @interlacejs/native-adapter@0.0.9

## 1.10.0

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
  - @interlacejs/player@0.5.0
  - @interlacejs/quiz@0.4.0
  - @interlacejs/native-adapter@0.0.8

## 1.9.0

### Minor Changes

- 03acfe9: - Core: blocking hooks take an optional `allowSkip` flag (default false; saved only when true). A skipped blocking hook does not snap the playhead back on a forward seek, and opens again only when playback reaches it from before.
  - Player: blocking content whose hook allows skipping shows the Skip button.
  - Editor: the timeline has a single "Add hook" button, which adds a blocking hook (change the type in Hook details). The `addBlockingLabel`/`addNonBlockingLabel`/`addBlockingHint`/`addNonBlockingHint` strings are replaced by `addHookLabel`/`addHookHint`, and the button's test id is now `keyframe-timeline-add`. Blocking hooks get a "Skip: Don't allow / Allow" setting in Hook details.

### Patch Changes

- Updated dependencies [03acfe9]
  - @interlacejs/core@0.4.0
  - @interlacejs/player@0.4.0
  - @interlacejs/native-adapter@0.0.7
  - @interlacejs/quiz@0.3.1

## 1.8.0

### Minor Changes

- 76841ce: - Editor: while the video plays, the timeline scrolls to keep the playhead in view.
  - Quiz: a new image picker. Drag an image in or browse (the main way), or use a URL instead. Uploads are stored in the quiz as data URLs, so no image hosting is needed; large images are scaled to fit 1280px and re-encoded. An added image shows as a thumbnail beside its alt text, with Replace and Remove.

### Patch Changes

- Updated dependencies [76841ce]
  - @interlacejs/quiz@0.3.0
  - @interlacejs/player@0.3.1

## 1.7.0

### Minor Changes

- 47236e9: - Clearer uploads: during an upload the video step is titled "Uploading video…", "No video selected yet." is hidden, the upload area shows just the file name and Cancel upload (no repeated "Uploading…"), and its border turns solid while it takes no drops.
  - New options: `showPreviewButton` (hide Preview and open it via the ref handle), `stickyOffset` (keep the editor's pinned header and video column below a host's pinned bar), and `onSourceStepChange` (know when the video step shows, e.g. to show a host's Replace video control).
  - New ref method `getCurrentTime()`: the authoring video's playhead in seconds, or `null` on the video step.

## 1.6.0

### Minor Changes

- 97e4340: New `headerActions` prop: host controls (e.g. a Cancel button) shown before Preview and Save, and in the video step's header. New `showSaveButton` prop (default `true`) to hide the built-in Save button and save from host UI with the ref handle's `save()`.

  Fix: with `stickyHeader`, the wide layout's pinned video column now stops below the header instead of sliding under it (which hid the top of the video).

## 1.5.0

### Minor Changes

- 185c042: - Uploads: drag and drop a video onto the upload area; **Retry** continues with the same file (resumable hosts pick up where they stopped), and a **Cancel upload** button aborts the `signal` now passed to `onUpload(file, { signal })`.
  - Clearer timeline: the empty state explains how to add a hook, the add buttons say where new hooks go ("Adds at the playhead (…)"), and the zoom buttons are captioned and named "Zoom timeline in/out", and the last ruler label no longer overlaps the previous one near the end of the video. The select-a-hook hint no longer repeats the timeline's message while there are no hooks.
  - New options: `stickyHeader`, `showReplaceVideoButton`, `hideEmptyInspector`, and a `ref` handle (`save()`, `openPreview()`, `replaceVideo()`) for triggering actions from host UI.

## 1.4.0

### Minor Changes

- 7eb5d23: New `createVideoAdapter` prop: a host adapter (e.g. `HlsVideoAdapter`) loads the authoring and preview videos, and adapters with quality levels get the player's quality control over the authoring video.

## 1.3.1

### Patch Changes

- Updated dependencies [c7fa8c1]
- Updated dependencies [c7fa8c1]
  - @interlacejs/core@0.3.0
  - @interlacejs/player@0.3.0
  - @interlacejs/native-adapter@0.0.6
  - @interlacejs/quiz@0.2.2

## 1.3.0

### Minor Changes

- fc92595: `InterlaceEditor` accepts `playbackSrc` and `attachMedia` to play a different source than `document.video.src` (e.g. an HLS stream through hls.js) in the authoring video and the preview. `playbackSrc` is playback-only: it is never serialized and does not affect dirty tracking. With `attachMedia`, the editor leaves the `<video>`'s `src` unset and calls `attachMedia(video, src)` instead, running the returned cleanup before re-attaching and on unmount or preview close. The loader type is exported as `MediaAttacher`.

### Patch Changes

- Updated dependencies [b70cd40]
  - @interlacejs/quiz@0.2.1
  - @interlacejs/player@0.2.1

## 1.2.1

### Patch Changes

- 75102d5: The timeline's last ruler label no longer overflows the strip, which made the timeline scroll sideways even when the whole video fit.

## 1.2.0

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

- 1b30893: Timeline wheel gestures: vertical wheel zooms around the pointer (smoothly on trackpads), and horizontal wheel or Shift+wheel pans. Horizontal scrolling no longer zooms out, and the page doesn't scroll while the pointer is over the timeline.
- Updated dependencies [f0a2ccf]
- Updated dependencies [8aabf79]
  - @interlacejs/core@0.2.0
  - @interlacejs/native-adapter@0.0.5
  - @interlacejs/player@0.2.0
  - @interlacejs/quiz@0.2.0

## 1.1.0

### Minor Changes

- ea16aec: Add an `onDirtyChange` prop to `InterlaceEditor` that reports when the editor has unsaved changes relative to the loaded document and the last save.

## 1.0.3

### Patch Changes

- Fix published package entry points: the `exports` map pointed at `./src/index.ts`, which is not included in the published tarball (only `dist/` ships), breaking resolution in strict resolvers like Vite. The `exports` map now points at the built `dist` files with proper `types`/`import`/`require` conditions, and the `module` field no longer references a non-existent `dist/index.mjs`.
- Updated dependencies
  - @interlacejs/core@0.1.3
  - @interlacejs/quiz@0.1.3
  - @interlacejs/player@0.1.3
  - @interlacejs/native-adapter@0.0.4

## 1.0.1

### Patch Changes

- Add per-package READMEs so every published npm page documents its install, its API surface, and where the full walkthrough lives.
- Updated dependencies
  - @interlacejs/core@0.1.1
  - @interlacejs/player@0.1.1
  - @interlacejs/quiz@0.1.1
  - @interlacejs/native-adapter@0.0.2

## 1.0.0

### Major Changes

- 6f737a6: Add `InterlaceEditor` and `VideoSourceInput` as the public authoring surface, and remove the `InteractiveMediaAuthoring` named export.
  - `InterlaceEditor` is the single drop-in component a host renders to author an interactive video document; it mirrors `InteractiveVideoPlayer` on the player side. It composes the authoring-time video source step (`VideoSourceInput`), the video preview with the player's `Anchor` + `BlockingOverlay` for a click-to-preview flow, `Timeline`, `PlacementEditor`, `ContentTypePicker`, and `ContentTypeEditorSlot`.
  - `VideoSourceInput` accepts a direct URL or a file; for files it calls the host-supplied `onUpload: (file) => Promise<url>` and awaits the resolved URL before writing it into the document. Loading and failure states are surfaced inline without crashing the authoring flow.
  - `@interlace/editor` now carries a runtime dependency on `@interlace/player` (added in this release; the editor reuses the player's `Anchor` and `BlockingOverlay` for the authoring preview rather than building a second renderer).
  - **Breaking:** the `InteractiveMediaAuthoring` named export and its props type are removed. Hosts that imported it must move to `InterlaceEditor`, whose props are not a drop-in replacement: `contentTypeRegistry` and `onUpload` are now required, `document` replaces `initialDocument`, `onSave` replaces `onSerializedChange`, and the new `adapterType` prop defaults to `"native"`.
  - The preview's "click an anchor" flow shows the content title only; it is not a full playback preview (the player's `BlockingOverlay` does not currently accept a children/render prop).
  - The preview renders `Anchor` for every item, including blocking hooks, so the authoring view differs visually from what learners see in playback (where anchors appear only for non-blocking items).
  - The `adapterType` prop is host-remembered, not persisted into the serialized document; the host must re-supply it on reload.
  - "Replace video" keeps the existing items; their timestamps may reference the old video's timeline (a re-encode case).
  - New exports: `InterlaceEditor`, `VideoSourceInput`, `EditorStrings`, `EditorTheme`, `VideoSourceInputStrings`, `VideoSourceValue`, `DEFAULT_EDITOR_STRINGS`, `DEFAULT_VIDEO_SOURCE_INPUT_STRINGS`, and the props types for each.

- aa5213e: Rework hook editing: the content editor now renders inline under the timeline, and new hooks start without a content type.
  - The `InterlaceEditor` no longer opens the content-instance editor in a modal. Selecting a hook shows a Hook section under the timeline containing Hook details (title, hook type, editable time/timespan inputs, the manual placement inputs, and content type selection) followed by the inline content editor.
  - **Behavior change:** adding a hook creates it _without_ a content type. The content editor stays hidden until a type is chosen in Hook details, which then creates the hook in the document. Hooks that have not been given a content type are editor-local only — `Save` does not serialize them.
  - The content-type picker section is removed from its previous position above the timeline; the picker now lives in Hook details for hooks without a content type. Hooks that already have one show their content type as read-only (switching an existing hook's type would discard its authored data).
  - **Breaking:** `InspectorPanel`'s props changed (it is now the Hook details panel: `entry` carries the resolved times, video duration, content type id, and registered types; new `onTimeChange` / `onContentTypeSelect` / `placement` props). New `ContentTypeEditor` export: the chrome-free inline surface that mounts a content type's `renderEditor` lifecycle (hosts label and place it).
  - `ContentTypeEditorSlot` is deprecated but still exported for hosts composing their own modal UX; the mount lifecycle it shares with the inline editor was extracted so both behave identically.

- 976a675: Replace the list-style `Timeline` / `TimelineEntry` with a zoomable keyframe timeline and a hook inspector.
  - **Breaking:** the `Timeline` and `TimelineEntry` named exports (and their props types) are removed. The new `KeyframeTimeline` component renders hooks the way a video editor does: blocking hooks as point keyframes, non-blocking hooks as draggable range bars, a scrubbable playhead, and zoom controls.
  - **Breaking:** the `onAddEntry` contract no longer creates hooks at time zero. New hooks land at the current playhead — the playhead is the keyframe insertion point.
  - Clicking a keyframe seeks the authoring video to the hook's anchor time and opens the content editor (the pre-existing select-to-edit contract, now driven from the strip).
  - Dragging a keyframe updates its timestamp; dragging a range bar moves both ends (duration preserved) and dragging its edges resizes one side. Drags snap to whole seconds; hold Shift to bypass. Keyboard: arrow keys nudge the selected keyframe or the playhead (1s, or 5s with Shift); the playhead is exposed as an ARIA slider.
  - New `InspectorPanel` export: the structured editor for the selected hook (title input, read-only type + time, delete). The editor renders it under the timeline strip.
  - `PlacementInputs` (split out of `PlacementEditor` in the previous release) and the `clampPlacement` / `PLACEMENT_MIN_SIZE` helpers are now exported for hosts composing the placement surface standalone.
  - New strings: the timeline and inspector accept their own `strings` overrides extending the core `Strings` base (`KeyframeTimelineStrings`, `InspectorPanelStrings`), with defaults derived from `DEFAULT_STRINGS`.

- e6fcb74: Rework `PlacementEditor` as a video-frame overlay and remove its intrinsic-dimension props.
  - `PlacementEditor` no longer renders its own gray placeholder box. It is now a transparent overlay that must be stacked (via a `position: relative` container) directly on top of a `<video>` element; the placement rectangle and resize handles map their percentages against the overlay's own rendered box.
  - **Breaking:** the `videoWidth` and `videoHeight` props are removed. Hosts that rendered `PlacementEditor` standalone must now wrap it in a positioned container with a real video underneath. Coordinate math no longer depends on the video's intrinsic pixel dimensions, which also fixes NaN placements when a hook is selected before the video's metadata has loaded.
  - **Breaking:** the X/Y/W/H numerical input panel has been split out of `PlacementEditor` into a new `PlacementInputs` component. Hosts that want the inputs should render `<PlacementInputs>` in their own toolbar area (the editor's `InterlaceEditor` renders it in a row below the video toolbar). Keeping the inputs out of the overlay frame stops them from occluding the video's native playback controls.
  - Placement changes are now clamped against the frame on every path (drag, 8 resize handles, and the X/Y/W/H numerical inputs via `PlacementInputs`), with distinct move and resize policies and a 1% minimum size so a hook can no longer be resized into invisibility.
  - The 8 resize handles (4 corners, 4 edges) are announced to assistive tech via `aria-label`; the rectangle is focusable and supports arrow-key nudging (1%, 5% with Shift).

- 809667c: The quiz content type now uses ONE canonical data format: `QuizData = { questions: QuizQuestionSpec[] }`, where each spec carries an `id`, `text`, optional `media`, `options` (option objects with ids), and `correctOptionId`. The legacy flat format (`question`/`options`/`correctIndex`) and all old→new transformation plumbing (`normalizeQuizData`, `RawQuizData`) were removed — every authored document is canonical multi-question. Scoring is one point per correctly answered question: `getMaximumScore(data)` is the question count and playback reports `onComplete(correctCount)` once on the final question. Authoring gains a question list with add/remove and per-question editing; playback shows one question at a time with a "Question i of n" indicator, per-question reveal/lock, and explicit Previous/Next navigation. Version stays 1.

### Minor Changes

- c2405af: Make interactive playback feel finished: completed blocking content now shows a completion feedback surface with a Continue button that resumes playback (playback no longer resumes automatically), blocking content can no longer be dismissed (it plays until interacted with and completed), non-blocking content opened in the overlay has a Skip control and reflects whether it can be taken again, the quiz player advances through multiple questions with explicit Previous / Next buttons (the final question's Next submits the aggregate score) instead of auto-advancing, and answered options get a clear correct/incorrect reveal, and the edit timeline now opens zoomed to the full video duration with no vertical scrolling and plain-wheel zoom control (scroll up zooms in, scroll down zooms out).
- af4641d: Allow re-typing hooks, stack overlapping keyframes into lanes, and deselect from the timeline background.
  - Hook details now offers the content type picker for hooks that already have a type: choosing a different type rebuilds the hook with that type's default content (data shapes differ per type) while preserving its time, placement, and title. Selecting the current type is a no-op.
  - Overlapping keyframes and range bars stack into vertical lanes on the timeline (greedy interval packing sorted by anchor time); the track grows to fit the lanes, and blocking diamonds occupy their rendered width so two keyframes stack exactly when their shapes would overlap.
  - Clicking empty timeline track — not a keyframe, range, or the ruler — deselects the selected hook via the new optional `onDeselect` prop on `KeyframeTimeline`.

### Patch Changes

- Updated dependencies [c2405af]
- Updated dependencies [809667c]
- Updated dependencies [bfccabf]
  - @interlace/core@0.1.0
  - @interlace/player@0.1.0
  - @interlace/quiz@0.1.0
  - @interlace/native-adapter@0.0.1
