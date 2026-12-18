/**
 * Times are shown and typed as m:ss (h:mm:ss from an hour), in whole
 * seconds, everywhere in the editor.
 */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/**
 * A video's length as m:ss, with the fraction dropped as the browser's own
 * player controls do (a 136.4s video reads 2:16 in both). Read from the
 * same video element, the label and the player never disagree. Float noise
 * just under a whole second still counts as that second.
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return formatTime(0);
  return formatTime(Math.floor(seconds + 0.001));
}

/**
 * Parses "m:ss", "h:mm:ss", "mm" (minutes only is NOT assumed: a bare
 * number is seconds, so "90" is 1:30). Returns null when unreadable.
 */
export function parseTime(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(":");
  if (parts.length > 3) return null;
  if (!parts.every((part) => /^\d+$/.test(part))) return null;
  const nums = parts.map(Number);
  // Seconds/minutes fields after the first must be < 60.
  if (nums.slice(1).some((n) => n >= 60)) return null;
  return nums.reduce((acc, n) => acc * 60 + n, 0);
}
