---
"@interlacejs/editor": minor
---

- Clearer uploads: during an upload the video step is titled "Uploading video…", "No video selected yet." is hidden, the upload area shows just the file name and Cancel upload (no repeated "Uploading…"), and its border turns solid while it takes no drops.
- New options: `showPreviewButton` (hide Preview and open it via the ref handle), `stickyOffset` (keep the editor's pinned header and video column below a host's pinned bar), and `onSourceStepChange` (know when the video step shows, e.g. to show a host's Replace video control).
- New ref method `getCurrentTime()`: the authoring video's playhead in seconds, or `null` on the video step.
