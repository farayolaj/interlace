import { describe, expect, it } from "vitest";
import { INTERLACE_STYLESHEET } from "../theme/theme";
import { COLORS } from "../theme/tokens";
import { ANCHOR_SHADOW, anchorLookStyle } from "./anchor-size";

describe("anchorLookStyle", () => {
  it("draws a closed anchor as an accent fill with a white border and dark ring", () => {
    expect(anchorLookStyle()).toEqual({
      backgroundColor: COLORS.accent,
      color: COLORS.accentContrast,
      border: "2px solid #ffffff",
      boxShadow: ANCHOR_SHADOW,
    });
    expect(ANCHOR_SHADOW).toMatch(/rgba\(0, 0, 0/);
  });

  it("inverts an opened anchor and keeps the ring", () => {
    expect(anchorLookStyle({ opened: true })).toEqual({
      backgroundColor: COLORS.surface,
      color: COLORS.accent,
      border: `2px solid ${COLORS.accent}`,
      boxShadow: ANCHOR_SHADOW,
    });
  });
});

describe("anchor pulse", () => {
  it("only animates when the viewer allows motion", () => {
    expect(INTERLACE_STYLESHEET).toContain("@keyframes interlace-anchor-pulse");
    expect(INTERLACE_STYLESHEET).toMatch(
      /@media \(prefers-reduced-motion:no-preference\)\{:where\(\.interlace-anchor--pulse\)\{animation:interlace-anchor-pulse/,
    );
  });
});
