import { expect, it } from "vitest";
import { findIssues } from "./checks";
import type { Project } from "./schema";
import { atBat, pitch, projectOf, scene, withScene } from "./testing";

const codes = (p: Project) => findIssues(p).map((i) => `${i.level}:${i.code}`);
const blank = pitch({ sourceId: null, time: null, resultTime: null });

it("揃っていれば何も出ない", () => expect(codes(projectOf())).toEqual([]));
it("打席がない", () => expect(codes(projectOf([]))).toEqual(["error:no-scenes"]));
it("範囲がない", () => expect(codes(withScene({ clips: [] }))).toEqual(["error:no-clips"]));
it("投球がない", () => expect(codes(withScene({ pitches: [] }))).toEqual(["warning:no-pitches"]));
it("最後の球の時刻がない", () =>
  expect(codes(withScene({ pitches: [pitch(), blank] }))).toEqual(["error:last-pitch-no-time"]));
it("最後の判定がどの範囲にも入らない", () =>
  expect(codes(withScene({ clips: [{ sourceId: "v1", in: 8, out: 20.5 }] }))).toEqual([
    "warning:result-not-shown",
  ]));
it("範囲の重なり", () => {
  const p = projectOf([scene(), scene({ id: "s2", clips: [{ sourceId: "v1", in: 12, out: 25 }] })]);
  expect(findIssues(p)).toMatchObject([{ level: "warning", code: "clip-overlap", sceneId: "s2" }]);
});
it("途中進塁の入力がない", () => {
  const atBats = [atBat({ hasAdvance: true })];
  expect(codes(projectOf([scene()], atBats))).toEqual(["warning:advance-unresolved"]);
  const overrides = [
    {
      from: { at: "pitch" as const, n: 1 },
      field: "bases" as const,
      value: [false, false, true] as [boolean, boolean, boolean],
    },
  ];
  expect(codes(projectOf([scene({ overrides })], atBats))).toEqual([]);
});
