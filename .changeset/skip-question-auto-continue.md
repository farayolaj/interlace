---
"@interlacejs/core": minor
"@interlacejs/player": minor
"@interlacejs/quiz": minor
"@interlacejs/editor": patch
---

Viewer review follow-ups:

- Docked anchors pulse twice after sliding in, to draw the eye (skipped under reduced motion).
- The completion surface continues by itself after 5 seconds; Continue counts down with a draining bar. `autoContinueSeconds` on BlockingOverlay changes it (0 turns it off).
- Skipping in multi-question quizzes: the header button reads "Skip quiz", and each unanswered question offers "Skip question" beside Next (it stays unanswered and earns no point). New `PlaybackCallbacks.allowSkip` and optional `ContentType.getSkipLabel(data)`.
- Editor preview: the "Preview" title sets its own colour, so host heading styles can't dim it.
