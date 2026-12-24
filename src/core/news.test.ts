import { expect, it } from "vitest";
import { newsAt, scoreLabel, starters } from "./news";
import { newsSettings, sceneNews } from "./newsDefaults";
import { atBat, gameOf, projectOf, scene } from "./testing";
import { buildTimeline } from "./timeline";
import type { AtBat, Project, Scene } from "./schema";

const homeRun = atBat({ resultCode: 8 });
/** 範囲は 8〜13秒と18〜26秒。結果は 21秒 = できあがりの8秒 */
const news = (
  scenePatch: Partial<Scene> = {},
  atBats: AtBat[] = [homeRun],
  patch: Partial<Project> = {},
): Project => ({
  ...projectOf([scene({ news: sceneNews(), ...scenePatch })], atBats),
  news: newsSettings(),
  ...patch,
});
const at = (project: Project, sec: number, isWhole = true) =>
  newsAt(project, buildTimeline(project), Math.round(sec * 30), isWhole);

it("対戦カードは、冒頭の映像がなければ最初の5秒に重ねる。その間は上の見出しを出さない", () => {
  expect(at(news(), 1)).toMatchObject({ card: true, bars: false });
  expect(at(news(), 5.5)).toMatchObject({ card: false, bars: true });
  expect(at(news(), 1, false)).toMatchObject({ card: false, bars: true });
});
it("冒頭と整列の映像があれば、前後につないで、そこに対戦カードと最終スコアを出す", () => {
  const p = news();
  const withEnds: Project = {
    ...p,
    news: {
      ...newsSettings(),
      opening: { sourceId: "v1", in: 0, out: 3 },
      closing: { sourceId: "v2", in: 5, out: 9 },
    },
  };
  const { clips, durationInFrames } = buildTimeline(withEnds);
  expect(clips.map((c) => c.kind)).toEqual(["opening", "scene", "scene", "closing"]);
  expect(durationInFrames).toBe((3 + 13 + 4) * 30);
  expect(at(withEnds, 1)).toMatchObject({ card: true, tag: null, final: null });
  expect(at(withEnds, 3.5)).toMatchObject({ card: false, bars: true });
  expect(at(withEnds, 17)).toMatchObject({
    card: false,
    band: null,
    final: { first: "1", last: "0", winner: "first" },
  });
});
it("得点の帯は、点が入った瞬間から場面の終わりまで出し、札と走者の表示は引っ込める", () => {
  const p = news({ news: sceneNews({ situation: true, tag: { who: "batter", label: "打者" } }) });
  expect(at(p, 7.9)).toMatchObject({
    band: null,
    tag: { side: "left", name: "打者三", team: "first" },
    situation: { inning: 1, outs: 1 },
  });
  expect(at(p, 8.1, false)).toMatchObject({
    tag: null,
    situation: null,
    band: {
      name: "打者三",
      label: "ホームラン",
      team: "first",
      first: "1",
      last: "0",
      scored: "first",
    },
  });
});
it("走者の表示がなければ、札は右に出す", () => {
  const p = news({ news: sceneNews({ tag: { who: "pitcher", label: "先発" } }) });
  expect(at(p, 6)?.tag).toEqual({ side: "right", name: "投手一", label: "先発", team: "last" });
});
it("点が入らなければ帯は出ない。文字は書き換えられる", () => {
  const same = atBat({
    after: { outs: 2, bases: [false, true, false], score: { first: 0, last: 0 } },
  });
  expect(at(news({}, [same]), 9, false).band).toBeNull();
  const p = news({ news: sceneNews({ band: "満塁弾" }) });
  expect(at(p, 9, false).band?.label).toBe("満塁弾");
});
it("打席の途中の進塁で入った点は、打者の名前なしでバッテリーエラーにする", () => {
  const strikeout = atBat({ resultCode: 1, hasAdvance: true });
  const p = news({ overrides: [{ from: { at: "result", n: 1 }, field: "scoreFirst", value: 1 }] }, [
    strikeout,
  ]);
  const early = at(p, 4, false).band;
  expect(early).toMatchObject({ name: "", label: "バッテリーエラー", first: "1" });
  // 三振しても、点が入ったのは途中なので変わらない
  expect(at(p, 9, false).band).toEqual(early);
});
it("得点の文字は、打席結果と走者から決まる", () => {
  const loaded = {
    outs: 0,
    bases: [true, true, true] as [boolean, boolean, boolean],
    score: { first: 0, last: 0 },
  };
  const label = (resultCode: number, before = homeRun.before) =>
    scoreLabel(atBat({ resultCode, before, after: before }));
  expect([5, 6, 7].map((c) => label(c))).toEqual(["タイムリー", "タイムリー", "タイムリー"]);
  expect([label(2, loaded), label(2), label(12, loaded), label(9), label(1)]).toEqual([
    "押し出し四球",
    "バッテリーエラー",
    "押し出し死球",
    "エラー",
    "バッテリーエラー",
  ]);
});
it("サヨナラの得点には x を付ける", () => {
  const top = atBat({ resultCode: 1, after: { ...homeRun.before, outs: 3 } });
  const last = atBat({
    id: "last-1-3",
    half: "bottom",
    after: { outs: 1, bases: [false, false, false], score: { first: 0, last: 1 } },
  });
  const p = news({ id: "last-1-3", atBatId: "last-1-3" }, [top, last]);
  expect(at(p, 9, false).band).toMatchObject({ last: "1x", scored: "last" });
  expect(at(p, 12.5).final).toEqual({ first: "0", last: "1x", winner: "last" });
});
it("先発は、相手の最初の打席の投手", () => {
  const bottom = atBat({ id: "last-1-1", half: "bottom", pitcherId: 3 });
  expect(starters(gameOf([atBat(), bottom]))).toEqual({ first: "打者三", last: "投手一" });
});
it("満塁の四球でも、暴投で走者が動いていれば押し出しにしない", () => {
  const walk = (bases: [boolean, boolean, boolean], first: number) =>
    scoreLabel(
      atBat({
        resultCode: 2,
        before: { outs: 2, bases: [true, true, true], score: { first: 4, last: 5 } },
        after: { outs: 2, bases, score: { first, last: 5 } },
      }),
    );
  expect(walk([true, true, true], 5)).toBe("押し出し四球");
  expect(walk([true, false, true], 6)).toBe("バッテリーエラー");
});
it("場面の始まりの得点を直していれば、そこから点が入るまで帯を出さない", () => {
  const p = news({
    overrides: [
      { from: { at: "start" }, field: "scoreFirst", value: 1 },
      { from: { at: "result", n: 1 }, field: "scoreFirst", value: 2 },
    ],
  });
  // 1球目の結果は 11秒 = できあがりの3秒
  expect(at(p, 2, false).band).toBeNull();
  expect(at(p, 3.5, false).band).toMatchObject({ label: "バッテリーエラー", first: "2" });
});
