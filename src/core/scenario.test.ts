import { expect, it } from "vitest";
import { findIssues } from "./checks";
import { draftScenario, readingSeconds } from "./scenario";
import { newsSettings, sceneNews } from "./newsDefaults";
import type { AtBat, BaseState } from "./schema";
import { atBat, projectOf, scene } from "./testing";

const state = (outs: number, bases: string, first: number, last: number): BaseState => ({
  outs,
  bases: [bases.includes("1"), bases.includes("2"), bases.includes("3")],
  score: { first, last },
});
const play = (
  id: string,
  resultCode: number,
  before: BaseState,
  after: BaseState,
  patch: Partial<AtBat> = {},
) =>
  atBat({
    id,
    half: id.startsWith("first") ? "top" : "bottom",
    resultCode,
    before,
    after,
    ...patch,
  });

const atBats = [
  play("first-1-1", 5, state(0, "", 0, 0), state(0, "1", 0, 0)),
  play("first-1-2", 8, state(0, "1", 0, 0), state(0, "", 2, 0)),
  play("first-1-3", 1, state(2, "", 2, 0), state(3, "", 2, 0)),
  play("last-1-1", 7, state(0, "", 2, 0), state(0, "3", 2, 0), { pitcherId: 21 }),
  play("last-1-2", 3, state(2, "3", 2, 0), state(3, "", 2, 0), { pitcherId: 3 }),
  play("last-1-3", 8, state(1, "12", 2, 0), state(1, "", 2, 3), { inning: 2, pitcherId: 3 }),
];
const drafted = () => draftScenario(projectOf([], atBats));

it("得点、長打、ピンチを断った打球を選び、試合の順に並べる", () => {
  expect(drafted().scenes.map((s) => s.id)).toEqual([
    "first-1-2",
    "last-1-1",
    "last-1-2",
    "last-1-3",
  ]);
});
it("原稿の下書きは、スコアにある事実だけで書く", () => {
  const { scenes, news } = drafted();
  expect(scenes.map((s) => s.news?.script)).toEqual([
    "1回表、先攻は無死一塁から、打者三のホームランで2点を先制。",
    "1回裏、後攻は打者三がスリーベースヒット。",
    "1回裏、二死三塁の場面。打者三が、打者三をゴロに打ち取る。",
    "2回裏、後攻は一死一、二塁から、打者三のホームランで3点。3-2と逆転。",
  ]);
  expect(news).toMatchObject({ closingScript: "試合は3-2で、後攻がサヨナラ勝ち。" });
  expect(news?.heading).toBe("後攻、サヨナラ勝ち");
});
it("投手が替わるたびに札を付け、得点圏に走者がいれば走者の表示を出す", () => {
  expect(drafted().scenes.map((s) => [s.news?.tag, s.news?.situation])).toEqual([
    [{ who: "pitcher", label: "先発" }, false],
    [{ who: "pitcher", label: "先発" }, false],
    [{ who: "pitcher", label: "中継ぎ" }, true],
    [{ who: "batter", label: "打者" }, true],
  ]);
});
it("もう一度作っても、選んだ打席と書き直した内容は変えない", () => {
  const p = drafted();
  const edited = {
    ...p,
    news: { ...newsSettings(), heading: "見出し" },
    scenes: [
      { ...p.scenes[1]!, news: sceneNews({ script: "書き直した" }) },
      { ...p.scenes[0]!, news: undefined },
    ],
  };
  const again = draftScenario(edited);
  expect(again.news?.heading).toBe("見出し");
  expect(again.scenes.map((s) => s.id)).toEqual(["last-1-1", "first-1-2"]);
  expect(again.scenes[0]?.news?.script).toBe("書き直した");
  expect(again.scenes[1]?.news?.script).toContain("ホームラン");
});
it("得点の多い試合でも、得点の場面は全部残す", () => {
  const many = Array.from({ length: 14 }, (_, i) =>
    play(`first-${i + 1}-1`, 8, state(0, "", i, 0), state(0, "", i + 1, 0)),
  );
  expect(draftScenario(projectOf([], many)).scenes).toHaveLength(14);
});
it("引き分けも書ける", () => {
  const tie = [
    play("first-1-1", 8, state(0, "", 0, 0), state(0, "", 1, 0)),
    play("last-1-1", 8, state(0, "", 1, 0), state(0, "", 1, 1)),
  ];
  const { news, scenes } = draftScenario(projectOf([], tie));
  expect(news?.closingScript).toBe("試合は1-1の引き分け。");
  expect(scenes[1]?.news?.script).toContain("1点。1-1の同点に追いつく。");
});
it("原稿が映像より長いと知らせる", () => {
  expect(readingSeconds("あ".repeat(60) + "、。")).toBeCloseTo(10);
  const long = scene({ news: sceneNews({ script: "あ".repeat(120) }) });
  const codes = (p: Parameters<typeof findIssues>[0]) => findIssues(p).map((i) => i.code);
  expect(codes({ ...projectOf([long]), news: newsSettings() })).toEqual(["script-too-long"]);
  expect(codes(projectOf([long]))).toEqual([]);
});
