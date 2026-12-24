import { expect, it } from "vitest";
import { buildTimeline, sortPitches } from "./timeline";
import { pitch, projectOf, withClip } from "./testing";

it("範囲をコマに直す", () => {
  const { clips, durationInFrames } = buildTimeline(projectOf());
  expect(clips).toEqual([
    {
      kind: "scene",
      sceneId: "s1",
      clipIndex: 0,
      from: 0,
      durationInFrames: 150,
      trimBefore: 240,
      sourceId: "v1",
    },
    {
      kind: "scene",
      sceneId: "s1",
      clipIndex: 1,
      from: 150,
      durationInFrames: 240,
      trimBefore: 540,
      sourceId: "v1",
    },
  ]);
  expect(durationInFrames).toBe(390);
});

it("1コマに満たない範囲も1コマにする", () => {
  expect(buildTimeline(withClip({ in: 1, out: 1.001 })).durationInFrames).toBe(1);
});

it("投球を動画の順、時刻の順に並べ、時刻のない投球は次の投球の直前に置く", () => {
  const { sources } = projectOf();
  const blank = pitch({ sourceId: null, time: null, resultTime: null, call: "foul" });
  const late = pitch({ time: 20, resultTime: 21 });
  const early = pitch({ time: 10 });
  const other = pitch({ sourceId: "v2", time: 1, resultTime: 2 });
  expect(sortPitches([other, blank, late, early], sources)).toEqual([early, blank, late, other]);
  expect(sortPitches([late, blank], sources)).toEqual([late, blank]);
});
