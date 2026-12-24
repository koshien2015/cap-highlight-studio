import { expect, it } from "vitest";
import { addScene, isSceneEmpty, removeScene } from "./scenes";
import { parseProject } from "./schema";
import { atBat, projectOf, scene } from "./testing";

const atBats = [
  atBat({ id: "first-1-1" }),
  atBat({ id: "last-1-1", half: "bottom" }),
  atBat({ id: "first-2-1", inning: 2 }),
];

it("後の打席を先に選んでも、試合の順に並ぶ", () => {
  const p = ["first-2-1", "first-1-1", "last-1-1"].reduce(addScene, projectOf([], atBats));
  expect(p.scenes.map((s) => s.atBatId)).toEqual(["first-1-1", "last-1-1", "first-2-1"]);
  expect(parseProject(p).ok).toBe(true);
});
it("同じ打席は二重に入らず、ない打席は入らない", () => {
  const p = projectOf([], atBats);
  expect(addScene(addScene(p, "first-1-1"), "first-1-1").scenes).toHaveLength(1);
  expect(addScene(p, "none")).toBe(p);
});
it("並べ替えた順は、足しても崩さない", () => {
  const p = projectOf(
    [scene({ id: "c", atBatId: "first-2-1" }), scene({ id: "a", atBatId: "first-1-1" })],
    atBats,
  );
  expect(addScene(p, "last-1-1").scenes.map((s) => s.atBatId)).toEqual([
    "first-2-1",
    "first-1-1",
    "last-1-1",
  ]);
});
it("1球入力を時刻なしの投球として入れ、途中の暴投で走者と得点を進める", () => {
  const imported = [
    { call: "ball" as const, type: 0, advance: true },
    { call: "swing" as const, type: 9, advance: false },
  ];
  const before = {
    outs: 1,
    bases: [true, false, true] as [boolean, boolean, boolean],
    score: { first: 2, last: 0 },
  };
  const p = addScene(
    projectOf([], [atBat({ before, hasAdvance: true, importedPitches: imported })]),
    "first-1-3",
  );
  expect(p.scenes[0]?.pitches[1]).toEqual({
    sourceId: null,
    time: null,
    resultTime: null,
    call: "swing",
    type: 9,
  });
  expect(p.scenes[0]?.overrides).toEqual([
    { from: { at: "result", n: 1 }, field: "bases", value: [false, true, false] },
    { from: { at: "result", n: 1 }, field: "scoreFirst", value: 3 },
  ]);
});
it("最後の球の進塁は、打席後の状態に任せる", () => {
  const imported = [{ call: "ball" as const, type: 0, advance: true }];
  const p = addScene(projectOf([], [atBat({ importedPitches: imported })]), "first-1-3");
  expect(p.scenes[0]?.overrides).toEqual([]);
});
it("外す。入力の有無が分かる", () => {
  expect(removeScene(projectOf(), "first-1-3").scenes).toEqual([]);
  expect(isSceneEmpty(scene())).toBe(false);
  expect(
    isSceneEmpty(
      scene({
        clips: [],
        pitches: [{ sourceId: null, time: null, resultTime: null, call: "ball", type: 0 }],
      }),
    ),
  ).toBe(true);
});
