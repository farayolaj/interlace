import { describe, expect, it } from "vitest";
import { formatDuration, formatTime, parseTime } from "./time-format";

describe("formatTime", () => {
  it("formats m:ss with zero-padded seconds", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(5)).toBe("0:05");
    expect(formatTime(65)).toBe("1:05");
    expect(formatTime(600)).toBe("10:00");
  });

  it("formats h:mm:ss from an hour", () => {
    expect(formatTime(3600)).toBe("1:00:00");
    expect(formatTime(3725)).toBe("1:02:05");
  });

  it("rounds to whole seconds", () => {
    expect(formatTime(4.4)).toBe("0:04");
    expect(formatTime(4.5)).toBe("0:05");
    expect(formatTime(59.6)).toBe("1:00");
  });

  it("treats negative and non-finite values as 0", () => {
    expect(formatTime(-3)).toBe("0:00");
    expect(formatTime(Number.NaN)).toBe("0:00");
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe("0:00");
  });
});

describe("parseTime", () => {
  it("parses m:ss and h:mm:ss", () => {
    expect(parseTime("3:05")).toBe(185);
    expect(parseTime("0:00")).toBe(0);
    expect(parseTime("1:02:05")).toBe(3725);
  });

  it("reads a bare number as seconds", () => {
    expect(parseTime("90")).toBe(90);
    expect(parseTime("7")).toBe(7);
  });

  it("ignores surrounding whitespace", () => {
    expect(parseTime("  1:30 ")).toBe(90);
  });

  it("returns null for unreadable text", () => {
    expect(parseTime("")).toBeNull();
    expect(parseTime("   ")).toBeNull();
    expect(parseTime("abc")).toBeNull();
    expect(parseTime("1:5x")).toBeNull();
    expect(parseTime("1.5")).toBeNull();
    expect(parseTime("-5")).toBeNull();
    expect(parseTime("1::05")).toBeNull();
    expect(parseTime("1:2:3:4")).toBeNull();
  });

  it("rejects seconds or minutes fields of 60 or more after the first", () => {
    expect(parseTime("1:60")).toBeNull();
    expect(parseTime("1:60:00")).toBeNull();
    expect(parseTime("75:00")).toBe(4500);
  });

  it("round-trips with formatTime", () => {
    for (const t of [0, 9, 61, 599, 3600, 3661]) {
      expect(parseTime(formatTime(t))).toBe(t);
    }
  });
});

describe("formatDuration", () => {
  it("drops the fraction of a video's length, like the player's controls", () => {
    expect(formatDuration(136.4)).toBe("2:16");
    expect(formatDuration(136.9)).toBe("2:16");
    expect(formatDuration(136.9996)).toBe("2:17");
    expect(formatDuration(136)).toBe("2:16");
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(Number.NaN)).toBe("0:00");
  });
});
