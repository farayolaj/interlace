---
"@interlacejs/core": minor
"@interlacejs/player": minor
"@interlacejs/editor": minor
---

- Core: blocking hooks take an optional `allowSkip` flag (default false; saved only when true). A skipped blocking hook does not snap the playhead back on a forward seek, and opens again only when playback reaches it from before.
- Player: blocking content whose hook allows skipping shows the Skip button.
- Editor: the timeline has a single "Add hook" button, which adds a blocking hook (change the type in Hook details). The `addBlockingLabel`/`addNonBlockingLabel`/`addBlockingHint`/`addNonBlockingHint` strings are replaced by `addHookLabel`/`addHookHint`, and the button's test id is now `keyframe-timeline-add`. Blocking hooks get a "Skip: Don't allow / Allow" setting in Hook details.
