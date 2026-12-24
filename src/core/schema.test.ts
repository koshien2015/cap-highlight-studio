import { expect, it } from "vitest";
import { createProject, parseProject } from "./schema";
import { newsSettings } from "./newsDefaults";
import { errorPaths, projectOf, withClip, withPitch, withScene } from "./testing";

it("新しい編集は検証を通る", () => {
  expect(parseProject(createProject("決勝")).ok).toBe(true);
});

it("打席・範囲・投球のある編集は検証を通る", () => {
  expect(parseProject(projectOf())).toMatchObject({ ok: true });
});

it("終了が開始以前の範囲を拒む", () => {
  expect(parseProject(withClip({ in: 10, out: 10 }))).toMatchObject({
    ok: false,
    errors: [{ path: "scenes.0.clips.0.out", message: "終了は開始より後にしてください" }],
  });
});

it("存在しない打席や動画を指すと、場所を返す", () => {
  expect(errorPaths(withScene({ atBatId: "first-9-9" }))).toContain("scenes.0.atBatId");
  expect(errorPaths(withClip({ sourceId: "none" }))).toContain("scenes.0.clips.0.sourceId");
  expect(errorPaths(withPitch({ sourceId: "none" }))).toContain("scenes.0.pitches.0.sourceId");
});

it("resultTime が time より前なら拒む", () => {
  expect(errorPaths(withPitch({ time: 5, resultTime: 4 }))).toContain(
    "scenes.0.pitches.0.resultTime",
  );
});

it("time があるのに sourceId や resultTime がない投球を拒む", () => {
  expect(errorPaths(withPitch({ time: 5, sourceId: null }))).toContain(
    "scenes.0.pitches.0.sourceId",
  );
  expect(errorPaths(withPitch({ time: 5, resultTime: null }))).toContain(
    "scenes.0.pitches.0.resultTime",
  );
});

it("時刻のない投球は通る", () => {
  expect(errorPaths(withPitch({ time: null, resultTime: null, sourceId: null }))).toEqual([]);
});

it("修正が存在しない投球を指すと拒む", () => {
  const overrides = [{ from: { at: "pitch" as const, n: 3 }, field: "outs" as const, value: 2 }];
  expect(errorPaths(withScene({ overrides }))).toContain("scenes.0.overrides.0.from.n");
});

it("id の重複を拒む", () => {
  const p = projectOf();
  expect(errorPaths({ ...p, scenes: [p.scenes[0], p.scenes[0]] })).toContain("scenes.1.id");
});

it("知らない schemaVersion を拒む", () => {
  expect(errorPaths({ ...createProject("x"), schemaVersion: 2 })).toContain("schemaVersion");
});

it("ニュースの冒頭と整列の範囲も確かめる", () => {
  const p = (opening: object) => ({
    ...projectOf(),
    news: { ...newsSettings(), opening, closing: { sourceId: "v1", in: 0, out: 1 } },
  });
  expect(errorPaths(p({ sourceId: "v1", in: 1, out: 2 }))).toEqual([]);
  expect(errorPaths(p({ sourceId: "v9", in: 2, out: 1 }))).toEqual([
    "news.opening.sourceId",
    "news.opening.out",
  ]);
});
