import { expect, it } from "vitest";
import { addClip, addPitch, movePitch, removePitch, updatePitch } from "./edit";
import type { Pitch, Scene } from "./schema";
import { pitch, projectOf, scene } from "./testing";

const { sources } = projectOf();
const blank = pitch({ sourceId: null, time: null, resultTime: null, call: "swing", type: 2 });
const fix = (n: number): Scene["overrides"] => [
  { from: { at: "pitch", n }, field: "outs", value: 2 },
];
const times = (s: Scene) => s.pitches.map((p) => p.time);

it("新しい投球は直前の球種を引き継ぎ、判定は1秒後になる", () => {
  const s = addPitch(scene(), { sourceId: "v1", time: 30 }, sources);
  expect(s.pitches.at(-1)).toEqual({
    sourceId: "v1",
    time: 30,
    resultTime: 31,
    call: "ball",
    type: 9,
  });
});
it("戻って投球を足すと時刻順に入り、修正の番号も付いていく", () => {
  const s = addPitch(scene({ overrides: fix(2) }), { sourceId: "v1", time: 15 }, sources);
  expect(times(s)).toEqual([10, 15, 20]);
  expect(s.overrides[0]?.from).toEqual({ at: "pitch", n: 3 });
});
it("時刻のない投球から順に時刻が入る", () => {
  const first = addPitch(
    scene({ pitches: [blank, { ...blank, call: "foul" }] }),
    { sourceId: "v1", time: 5 },
    sources,
  );
  expect(first.pitches[0]).toEqual({
    sourceId: "v1",
    time: 5,
    resultTime: 6,
    call: "swing",
    type: 2,
  });
  expect(times(addPitch(first, { sourceId: "v1", time: 9 }, sources))).toEqual([5, 9]);
});
it("動画の終わり近くでも、判定は長さを超えない", () => {
  expect(
    addPitch(scene(), { sourceId: "v1", time: 99.5 }, sources).pitches.at(-1)?.resultTime,
  ).toBe(100);
});
it("投球を消すと、その投球への修正も消え、後の番号は詰まる", () => {
  const overrides = [...fix(1), ...fix(2)];
  const s = removePitch(scene({ overrides }), 0);
  expect(times(s)).toEqual([20]);
  expect(s.overrides.map((o) => o.from)).toEqual([{ at: "pitch", n: 1 }]);
});
it("時刻を変えると並び直し、判定も同じだけ動く", () => {
  const s = updatePitch(scene({ overrides: fix(1) }), 0, { time: 25 }, sources);
  expect(s.pitches.map((p) => [p.time, p.resultTime])).toEqual([
    [20, 21],
    [25, 26],
  ]);
  expect(s.overrides[0]?.from).toEqual({ at: "pitch", n: 2 });
});
it("判定を投球より前にはできない", () => {
  expect(updatePitch(scene(), 0, { resultTime: 9 }, sources).pitches[0]?.resultTime).toBe(10);
});
it("範囲は動画と時刻の順に入る", () => {
  const s = addClip(
    addClip(scene(), { sourceId: "v2", in: 0, out: 1 }, sources),
    { sourceId: "v1", in: 14, out: 15 },
    sources,
  );
  expect(s.clips.map((c) => `${c.sourceId}:${c.in}`)).toEqual(["v1:8", "v1:14", "v1:18", "v2:0"]);
});

const calls = (s: Scene) => s.pitches.map((p) => [p.call, p.time]);
const imported = (...list: Pitch["call"][]) =>
  scene({ clips: [], pitches: list.map((call) => ({ ...blank, call })) });

it("時刻のない投球が残っていても、打ち直した投球は元の場所に入る", () => {
  let s = imported("ball", "called", "foul", "ball", "inPlay");
  for (const time of [10, 20, 30]) s = addPitch(s, { sourceId: "v1", time }, sources);
  s = addPitch(removePitch(s, 1), { sourceId: "v1", time: 20 }, sources);
  expect(calls(s)).toEqual([
    ["ball", 10],
    ["ball", 20],
    ["foul", 30],
    ["ball", null],
    ["inPlay", null],
  ]);
});
it("選んでいる時刻のない投球に時刻を入れる。最後の球だけに入れられる", () => {
  const s = addPitch(imported("ball", "foul", "inPlay"), { sourceId: "v1", time: 40 }, sources, 2);
  expect(calls(s)).toEqual([
    ["ball", null],
    ["foul", null],
    ["inPlay", 40],
  ]);
});
it("後の球に先に時刻を入れても、続きは順番どおりに入る", () => {
  let s = addPitch(imported("ball", "foul", "inPlay"), { sourceId: "v1", time: 40 }, sources, 1);
  s = addPitch(s, { sourceId: "v1", time: 50 }, sources, 1);
  expect(calls(s)).toEqual([
    ["ball", null],
    ["foul", 40],
    ["inPlay", 50],
  ]);
});
it("投球の時刻を今の場所に直せる。時刻がなければ判定は1秒後、あれば間隔を保つ", () => {
  const first = movePitch(imported("ball"), 0, { sourceId: "v1", time: 5 }, sources);
  expect(first.pitches[0]).toMatchObject({ sourceId: "v1", time: 5, resultTime: 6 });
  const slow = updatePitch(first, 0, { resultTime: 8 }, sources);
  expect(movePitch(slow, 0, { sourceId: "v1", time: 7 }, sources).pitches[0]).toMatchObject({
    time: 7,
    resultTime: 10,
  });
  expect(movePitch(slow, 0, { sourceId: "v2", time: 1 }, sources).pitches[0]).toMatchObject({
    sourceId: "v2",
    time: 1,
    resultTime: 2,
  });
});
