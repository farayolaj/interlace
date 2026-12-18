import { describe, expect, it } from "vitest";
import { ContentInstance } from "../content/content-instance";
import { ContentState } from "../content/types";
import {
  fakeContentInstance,
  fakeContentRecord,
} from "../fakes/content-instance";
import { fakeContentType } from "../fakes/content-type";
import { Hook } from "../hook/types";
import { InteractiveMediaController } from "./controller";

describe("InteractiveMediaController", () => {
  const createInstance = ({
    id,
    contentTypeId = "quiz",
    hook,
  }: {
    id: string;
    contentTypeId?: string;
    hook?: Hook;
  }): ContentInstance => {
    const record = fakeContentRecord({
      id,
      title: `Content ${id}`,
      contentTypeId,
      data: {},
      state: ContentState.PENDING,
      hook,
    });

    const contentType = fakeContentType({
      getId: () => contentTypeId,
      getVersion: () => 1,
      getMaximumScore: () => 100,
      renderEditor: () => {},
      renderPlayback: () => {},
    });

    return fakeContentInstance({ record, contentType });
  };

  it("triggers blocking hook at timestamp", () => {
    const instance = createInstance({
      id: "c1",
      hook: {
        type: "blocking",
        timestamp: 10,
        placement: { x: 50, y: 50, width: 20, height: 20 },
      },
    });
    const controller = new InteractiveMediaController([instance], 60);

    const requestPauseCalls: any[] = [];
    controller.on("requestPause", () => requestPauseCalls.push(true));

    controller.tick(5);
    expect(instance.getState()).toBe(ContentState.PENDING);
    expect(requestPauseCalls).toHaveLength(0);

    controller.tick(10);
    expect(instance.getState()).toBe(ContentState.OPEN);
    expect(requestPauseCalls).toHaveLength(1);
  });

  it("encounters non-blocking hook within time range", () => {
    const instance = createInstance({
      id: "c1",
      hook: {
        type: "non-blocking",
        start: 10,
        end: 20,
        placement: { x: 50, y: 50, width: 20, height: 20 },
        revealBehavior: "click",
      },
    });
    const controller = new InteractiveMediaController([instance], 60);

    controller.tick(5);
    expect(instance.getState()).toBe(ContentState.PENDING);

    controller.tick(15);
    expect(instance.getState()).toBe(ContentState.VISIBLE);
  });

  it("snaps back on forward seek past unfinished blocking content", () => {
    const instance1 = createInstance({
      id: "c1",
      hook: {
        type: "blocking",
        timestamp: 10,
        placement: { x: 50, y: 50, width: 20, height: 20 },
      },
    });

    const instance2 = createInstance({
      id: "c2",
      hook: {
        type: "blocking",
        timestamp: 20,
        placement: { x: 50, y: 50, width: 20, height: 20 },
      },
    });

    const controller = new InteractiveMediaController(
      [instance1, instance2],
      60,
    );

    controller.tick(5);

    const seekCalls: number[] = [];
    controller.on("requestSeek", (e) => seekCalls.push(e.timeInSeconds));

    // User seeks forward past first unfinished blocking content
    controller.handleUserSeek(25);

    // Should snap back to first blocking content at timestamp 10
    expect(seekCalls).toContainEqual(10);
  });

  describe("forward jumps past blocking content", () => {
    const blockingAt = (id: string, timestamp: number) =>
      createInstance({
        id,
        hook: {
          type: "blocking",
          timestamp,
          placement: { x: 50, y: 50, width: 20, height: 20 },
        },
      });

    const track = (controller: InteractiveMediaController) => {
      const seeks: number[] = [];
      let pauses = 0;
      controller.on("requestSeek", (e) => seeks.push(e.timeInSeconds));
      controller.on("requestPause", () => pauses++);
      return { seeks, pauses: () => pauses };
    };

    describe("skippable blocking hooks (allowSkip)", () => {
      const skippableAt = (id: string, timestamp: number) =>
        createInstance({
          id,
          hook: {
            type: "blocking",
            timestamp,
            allowSkip: true,
            placement: { x: 50, y: 50, width: 20, height: 20 },
          },
        });

      it("stays skipped when playback resumes from its frame", () => {
        const c1 = skippableAt("c1", 10);
        const controller = new InteractiveMediaController([c1], 60);
        controller.tick(9.99);
        controller.tick(10);
        expect(c1.getState()).toBe(ContentState.OPEN);
        c1.skip();
        const calls = track(controller);

        controller.tick(10.005);
        controller.tick(10.2);

        expect(c1.getState()).toBe(ContentState.SKIPPED);
        expect(calls.pauses()).toBe(0);
        expect(calls.seeks).toEqual([]);
      });

      it("does not snap back to it on a forward jump", () => {
        const c1 = skippableAt("c1", 10);
        const controller = new InteractiveMediaController([c1], 60);
        controller.tick(10);
        c1.skip();
        controller.tick(3);
        const calls = track(controller);

        controller.tick(30);

        expect(calls.seeks).toEqual([]);
        expect(c1.getState()).toBe(ContentState.SKIPPED);
      });

      it("opens again when playback reaches it from before", () => {
        const c1 = skippableAt("c1", 10);
        const controller = new InteractiveMediaController([c1], 60);
        controller.tick(10);
        c1.skip();
        controller.tick(5, false);
        controller.tick(9.99);

        controller.tick(10);

        expect(c1.getState()).toBe(ContentState.OPEN);
      });
    });

    it("snaps back when a tick observes the seek before the seek event", () => {
      const c1 = blockingAt("c1", 10);
      const controller = new InteractiveMediaController([c1], 60);
      controller.tick(5);
      const calls = track(controller);

      // rAF reads the new currentTime before the adapter's seek event fires.
      controller.tick(25);
      controller.handleUserSeek(25);

      expect(calls.seeks).toEqual([10]);
      expect(calls.pauses()).toBeGreaterThan(0);
      expect(c1.getState()).toBe(ContentState.OPEN);
      controller.tick(10);
      expect(controller.getRenderState(10).activeBlockingContentId).toBe("c1");
    });

    it("snaps back when scrubbing forward while paused", () => {
      const c1 = blockingAt("c1", 10);
      const controller = new InteractiveMediaController([c1], 60);
      controller.tick(5, false);
      const calls = track(controller);

      controller.tick(25, false);

      expect(calls.seeks).toEqual([10]);
      expect(c1.getState()).toBe(ContentState.OPEN);
    });

    it("catches a blocking hook skipped over by a dropped frame", () => {
      const c1 = blockingAt("c1", 10);
      const controller = new InteractiveMediaController([c1], 60);
      controller.tick(9.98);
      const calls = track(controller);

      controller.tick(10.2);

      expect(calls.seeks).toEqual([10]);
      expect(c1.getState()).toBe(ContentState.OPEN);
    });

    it("snaps to the earliest unfinished hook and skips completed ones", () => {
      const c1 = blockingAt("c1", 10);
      const c2 = blockingAt("c2", 20);
      const controller = new InteractiveMediaController([c1, c2], 60);
      controller.tick(10);
      c1.complete(1);
      const calls = track(controller);

      controller.tick(40);

      expect(calls.seeks).toEqual([20]);
      expect(c2.getState()).toBe(ContentState.OPEN);
    });

    it("re-pauses on a dismissed (still open) hook when jumping past it", () => {
      const c1 = blockingAt("c1", 10);
      const controller = new InteractiveMediaController([c1], 60);
      controller.tick(5);
      controller.tick(10); // opens; the user dismisses without completing
      controller.tick(3); // rewinds
      const calls = track(controller);

      controller.tick(25);

      expect(calls.seeks).toEqual([10]);
      expect(calls.pauses()).toBe(1);
    });

    it("lets playback continue after a dismissed hook", () => {
      const c1 = blockingAt("c1", 10);
      const controller = new InteractiveMediaController([c1], 60);
      controller.tick(5);
      controller.tick(10);
      const calls = track(controller);

      controller.tick(10.016);
      controller.tick(11);

      expect(calls.seeks).toEqual([]);
    });

    it("treats the first tick as the baseline (host sought before ticking)", () => {
      const c1 = blockingAt("c1", 10);
      const controller = new InteractiveMediaController([c1], 60);
      const calls = track(controller);

      controller.tick(30);
      controller.tick(30.016);

      expect(calls.seeks).toEqual([]);
      expect(c1.getState()).toBe(ContentState.PENDING);
    });

    it("does not snap back after setPosition (e.g. resuming)", () => {
      const c1 = blockingAt("c1", 10);
      const controller = new InteractiveMediaController([c1], 60);
      controller.tick(0);
      const calls = track(controller);

      controller.setPosition(30);
      controller.tick(30);
      controller.tick(30.016);

      expect(calls.seeks).toEqual([]);
      expect(c1.getState()).toBe(ContentState.PENDING);
    });
  });

  it("keeps the anchor past its end time until it is dismissed", () => {
    const instance = createInstance({
      id: "c1",
      hook: {
        type: "non-blocking",
        start: 10,
        end: 20,
        placement: { x: 50, y: 50, width: 20, height: 20 },
        revealBehavior: "click",
      },
    });
    const controller = new InteractiveMediaController([instance], 60);

    controller.tick(15); // Encounter content
    expect(instance.getState()).toBe(ContentState.VISIBLE);

    controller.tick(25); // Past `end`: docked anchors ignore it
    expect(instance.getState()).toBe(ContentState.VISIBLE);
    expect(controller.getRenderState(25).visibleAnchorIds).toEqual(["c1"]);

    controller.dismissAnchor("c1"); // Closed (or opened) by the viewer
    controller.tick(26);
    expect(controller.getRenderState(26).visibleAnchorIds).toEqual([]);
  });

  it("shows a dismissed anchor again once playback returns before its start", () => {
    const instance = createInstance({
      id: "c1",
      hook: {
        type: "non-blocking",
        start: 10,
        end: 20,
        placement: { x: 50, y: 50, width: 20, height: 20 },
        revealBehavior: "click",
      },
    });
    const controller = new InteractiveMediaController([instance], 60);

    controller.tick(15);
    controller.dismissAnchor("c1");
    expect(controller.getRenderState(15).visibleAnchorIds).toEqual([]);

    controller.tick(5, false); // Rewind before its start
    controller.tick(12);
    expect(controller.getRenderState(12).visibleAnchorIds).toEqual(["c1"]);
  });

  it("marks active non-blocking content as skipped at video end", () => {
    const instance = createInstance({
      id: "c1",
      hook: {
        type: "non-blocking",
        start: 50,
        end: 60,
        placement: { x: 50, y: 50, width: 20, height: 20 },
        revealBehavior: "click",
      },
    });
    const controller = new InteractiveMediaController([instance], 60);

    const finishedEvents: any[] = [];
    controller.on("finished", (e) => finishedEvents.push(e));

    controller.tick(55); // Encounter
    expect(instance.getState()).toBe(ContentState.VISIBLE);

    controller.tick(60); // Video ends
    expect(instance.getState()).toBe("skipped");
    expect(finishedEvents).toHaveLength(1);
    // The anchor stays on the last frame until the viewer closes it.
    expect(controller.getRenderState(60).visibleAnchorIds).toEqual(["c1"]);
  });

  it("shows one anchor at a time: a newer one replaces the older", () => {
    const instance1 = createInstance({
      id: "c1",
      hook: {
        type: "non-blocking",
        start: 10,
        end: 20,
        placement: { x: 50, y: 50, width: 20, height: 20 },
        revealBehavior: "click",
      },
    });
    const instance2 = createInstance({
      id: "c2",
      hook: {
        type: "non-blocking",
        start: 30,
        end: 40,
        placement: { x: 50, y: 50, width: 20, height: 20 },
        revealBehavior: "click",
      },
    });

    const controller = new InteractiveMediaController(
      [instance1, instance2],
      60,
    );

    controller.tick(15);
    let state = controller.getRenderState(15);
    expect(state.visibleAnchorIds).toContain("c1");
    expect(state.visibleAnchorIds).not.toContain("c2");

    controller.tick(35);
    state = controller.getRenderState(35);
    expect(state.visibleAnchorIds).not.toContain("c1");
    expect(state.visibleAnchorIds).toContain("c2");
  });

  it("keeps a skipped non-blocking hook anchored inside its in-frame window", () => {
    const instance = createInstance({
      id: "c1",
      hook: {
        type: "non-blocking",
        start: 10,
        end: 20,
        placement: { x: 50, y: 50, width: 20, height: 20 },
        revealBehavior: "click",
      },
    });
    const controller = new InteractiveMediaController([instance], 60);

    controller.tick(15); // Encounter -> VISIBLE
    instance.skip(); // Earlier open went out-of-frame; auto-skipped
    expect(instance.getState()).toBe(ContentState.SKIPPED);

    // Still in-window: the anchor id renders so the hook can be re-taken.
    const inFrame = controller.getRenderState(15);
    expect(inFrame.visibleAnchorIds).toContain("c1");
    expect(inFrame.completedTagIds).not.toContain("c1");
  });

  it("never anchors or tags a completed non-blocking hook", () => {
    const instance = createInstance({
      id: "c1",
      hook: {
        type: "non-blocking",
        start: 10,
        end: 20,
        placement: { x: 50, y: 50, width: 20, height: 20 },
        revealBehavior: "click",
      },
    });
    const controller = new InteractiveMediaController([instance], 60);

    controller.tick(15); // Encounter -> VISIBLE
    instance.open();
    instance.complete(100);
    expect(instance.getState()).toBe(ContentState.COMPLETED);

    const inFrame = controller.getRenderState(15);
    expect(inFrame.visibleAnchorIds).not.toContain("c1");
    expect(inFrame.completedTagIds).not.toContain("c1");
  });

  it("drops the anchor before its start", () => {
    const instance = createInstance({
      id: "c1",
      hook: {
        type: "non-blocking",
        start: 10,
        end: 20,
        placement: { x: 50, y: 50, width: 20, height: 20 },
        revealBehavior: "click",
      },
    });
    const controller = new InteractiveMediaController([instance], 60);

    controller.tick(15); // Encounter -> VISIBLE
    instance.skip();

    const outOfFrame = controller.getRenderState(5);
    expect(outOfFrame.visibleAnchorIds).not.toContain("c1");
    expect(outOfFrame.completedTagIds).not.toContain("c1");
  });

  it("computes aggregated result", () => {
    const instance1 = createInstance({
      id: "c1",
      hook: {
        type: "blocking",
        timestamp: 10,
        placement: { x: 50, y: 50, width: 20, height: 20 },
      },
    });
    const instance2 = createInstance({
      id: "c2",
      hook: {
        type: "blocking",
        timestamp: 20,
        placement: { x: 50, y: 50, width: 20, height: 20 },
      },
    });

    const controller = new InteractiveMediaController(
      [instance1, instance2],
      60,
    );

    let finishedResult: any;
    controller.on("finished", (e) => {
      finishedResult = e.aggregatedResult;
    });

    controller.tick(10);
    instance1.complete(75);

    controller.tick(20);
    instance2.skip();

    controller.tick(60);

    expect(finishedResult).toBeDefined();
    expect(finishedResult.numerator).toBe(75);
    expect(finishedResult.denominator).toBe(200);
    expect(finishedResult.percentage).toBe(37.5);
  });

  describe("previouslyCompletedIds", () => {
    const blockingAt = (t: number): Hook => ({
      type: "blocking",
      timestamp: t,
      placement: { x: 0, y: 0, width: 10, height: 10 },
    });

    it("does not snap back to blocking items completed in an earlier session", () => {
      const item = createInstance({ id: "a", hook: blockingAt(5) });
      const controller = new InteractiveMediaController([item], 30, {
        previouslyCompletedIds: ["a"],
      });
      const seeks: number[] = [];
      controller.on("requestSeek", (e) => seeks.push(e.timeInSeconds));
      controller.tick(1, true);
      controller.handleUserSeek(20);
      expect(seeks).toEqual([]);
      expect(controller.wasPreviouslyCompleted("a")).toBe(true);
    });

    it("still opens them when playback reaches them naturally", () => {
      const item = createInstance({ id: "a", hook: blockingAt(5) });
      const controller = new InteractiveMediaController([item], 30, {
        previouslyCompletedIds: ["a"],
      });
      controller.tick(4.99, true);
      controller.tick(5, true);
      expect(item.getState()).toBe(ContentState.OPEN);
    });

    it("keeps snapping back for items not completed before", () => {
      const item = createInstance({ id: "b", hook: blockingAt(5) });
      const controller = new InteractiveMediaController([item], 30, {
        previouslyCompletedIds: ["a"],
      });
      const seeks: number[] = [];
      controller.on("requestSeek", (e) => seeks.push(e.timeInSeconds));
      controller.tick(1, true);
      controller.handleUserSeek(20);
      expect(seeks).toEqual([5]);
    });
  });
});
