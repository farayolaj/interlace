import { Hook, isBlockingHook } from "./types";

export interface HookOverlapViolation {
  /** "nonblocking-spatial-overlap" is kept for compatibility; it is no longer reported. */
  type: "blocking-overlap" | "nonblocking-spatial-overlap";
  hookIndex1: number;
  hookIndex2: number;
  description: string;
}

export interface HookValidationOptions {
  /** Minimum time (in seconds) that must separate two blocking hooks */
  minBlockingSeparation?: number;
}

/**
 * Validates hook overlaps according to the library's rules:
 * - Blocking hooks must not overlap with other blocking hooks (respect minBlockingSeparation)
 * Non-blocking hooks never conflict: their anchors dock and only the newest
 * shows, so "nonblocking-spatial-overlap" is no longer reported.
 */
export function validateHookOverlaps(
  hooks: Hook[],
  options: HookValidationOptions = {},
): HookOverlapViolation[] {
  const violations: HookOverlapViolation[] = [];
  const minBlockingSeparation = options.minBlockingSeparation ?? 1; // Default 1 second

  for (let i = 0; i < hooks.length; i++) {
    const hookA = hooks[i];
    if (!hookA) continue;

    for (let j = i + 1; j < hooks.length; j++) {
      const hookB = hooks[j];
      if (!hookB) continue;

      // Check blocking-vs-blocking overlap
      if (isBlockingHook(hookA) && isBlockingHook(hookB)) {
        const timeDiff = Math.abs(hookA.timestamp - hookB.timestamp);
        if (timeDiff < minBlockingSeparation) {
          violations.push({
            type: "blocking-overlap",
            hookIndex1: i,
            hookIndex2: j,
            description: `Blocking hooks ${i} and ${j} are too close together (separation: ${timeDiff}s, required: ${minBlockingSeparation}s)`,
          });
        }
      }

      // Blocking hooks can overlap with non-blocking hooks spatially/temporally, but
      // the non-blocking hook's time range should not fully contain the blocking timestamp
      // (this is more of a UX concern; not enforced here as per design doc)
    }
  }

  return violations;
}
