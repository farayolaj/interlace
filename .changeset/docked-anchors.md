---
"@interlacejs/core": minor
"@interlacejs/player": minor
"@interlacejs/editor": minor
"@interlacejs/quiz": minor
---

Docked anchors and an editor review pass.

- Non-blocking interactions show as an anchor docked to the bottom of the video, or to its left or right half (the video shrinks to the other half). It slides in at the start time and stays until the viewer opens it or closes it with ×. New `dock` hook field, `controller.dismissAnchor()`, and `onAnchorDismiss`/`adapter` props on `OverlayLayer`.
- Opened anchor content shows where the anchor was docked, inside the player: a side dock fills that half beside the shrunk video (the split holds while it's open), a bottom dock shows a card over the video. New `dock` prop on `BlockingOverlay` and `openContentId` on `OverlayLayer`; without `dock` the overlay still covers the page (blocking content).
- Motion: a bottom-docked card fades and lifts in over a fading dim; a closed or opened anchor slides back out to its edge; Skip and Continue play the content's exit before the video resumes. All of it is skipped under reduced motion.
- Skip is a quiet outlined button (it was solid red), and fades out once the content is completed.
- Editor: overlays have a start time and an anchor position (Bottom / Left half / Right half) instead of a range and X/Y; "Interaction type" label; no "needs attention" box or row tag (a blocked Save lists the problems); default titles from the type plus the time (`ContentType.getDefaultTitle`, e.g. "Spot Check 1:04"), which follow the interaction when it moves; timeline labels truncate with the full title on hover, and selected interactions stand out; duration label drops the fraction like the player's own controls; bold titles and primary actions, semibold labels; `belowVideo` slot.
- Quiz: no shuffle notice box; the options hint says "Options are shuffled. Type correct answer as first option."; description "Pauses video for learner to answer a comprehension question." and default title "Spot Check".
