/**
 * Whether entrance/exit animations should run: the viewer has not asked
 * for reduced motion. False where `matchMedia` is missing (e.g. tests), so
 * exits there happen at once.
 */
export function motionAllowed(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: no-preference)").matches
  );
}

/** Longest exit animation in the stylesheet, plus a margin. */
export const EXIT_MS = 220;
