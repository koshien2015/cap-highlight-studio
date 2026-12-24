import { expect, it } from "vitest";
import { newsSettings, sceneNews } from "./newsDefaults";
import { errorPaths, atBat, projectOf, scene } from "./testing";
import { headingLines, PORTRAIT, setPortrait, shortsAt } from "./shorts";
import { buildTimeline } from "./timeline";
import type { Project } from "./schema";

/** 範囲は 8〜13秒と18〜26秒。結果は 21秒 = できあがりの8秒 */
const shorts = (): Project => ({
  ...projectOf([scene({ news: sceneNews({ caption: "一死二塁" }) })], [atBat({ resultCode: 8 })]),
  news: newsSettings(),
  output: { ...PORTRAIT, fps: 30 },
});
const at = (project: Project, sec: number) =>
  shortsAt(project, buildTimeline(project), Math.round(sec * 30), true);

it("最初から、回と走者と得点と説明を出す。点が入ったら、説明を得点の帯に替える", () => {
  expect(at(shorts(), 1)).toMatchObject({
    now: { inning: 1, half: "top", outs: 1, bases: [false, true, false] },
    first: "0",
    last: "0",
    caption: "一死二塁",
    band: null,
    final: null,
  });
  expect(at(shorts(), 8.5)).toMatchObject({
    first: "1",
    last: "0",
    caption: "",
    band: { label: "ホームラン", name: "打者三" },
  });
});
it("最後は最終スコアだけにする", () => {
  expect(at(shorts(), 12.5)).toMatchObject({
    now: null,
    first: "1",
    last: "0",
    caption: "",
    band: null,
    final: { winner: "first" },
  });
});
it("見出しは、読点か空白で行を分ける", () => {
  expect(headingLines("2点差の二死満塁から、サヨナラ")).toEqual([
    "2点差の二死満塁から",
    "サヨナラ",
  ]);
  expect(headingLines("逆転 勝ち")).toEqual(["逆転", "勝ち"]);
  expect(headingLines("")).toEqual([]);
});
it("縦と横を切り替えても、fps は変えない", () => {
  const wide: Project = { ...shorts(), output: { width: 1920, height: 1080, fps: 60 } };
  expect(setPortrait(wide, true).output).toEqual({ width: 1080, height: 1920, fps: 60 });
  expect(setPortrait(setPortrait(wide, true), false).output).toEqual(wide.output);
});
it("縦はニュースの見た目だけで使える", () => {
  expect(errorPaths(shorts())).toEqual([]);
  expect(errorPaths({ ...shorts(), news: undefined })).toEqual(["output"]);
  expect(errorPaths({ ...shorts(), output: { width: 1080, height: 1080, fps: 30 } })).not.toEqual(
    [],
  );
});
it("範囲ごとに、映す位置を持てる", () => {
  const p = shorts();
  const clip = { sourceId: "v1", in: 8, out: 13, focus: 0.7 };
  const moved = { ...p, scenes: [scene({ clips: [clip] })] };
  expect(errorPaths(moved)).toEqual([]);
  expect(buildTimeline(moved).clips[0]).toMatchObject({ focus: 0.7 });
  expect(errorPaths({ ...p, scenes: [scene({ clips: [{ ...clip, focus: 1.2 }] })] })).toEqual([
    "scenes.0.clips.0.focus",
  ]);
});
