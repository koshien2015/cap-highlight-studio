import { expect, it } from "vitest";
import { applyCorrections } from "./corrections";
import type { AtBatCorrection, BaseState, Corrections, Game } from "./schema";
import { atBat, gameOf } from "./testing";

const state = (outs: number, bases: string, first: number, last = 0): BaseState => ({
  outs,
  bases: [bases[0] === "1", bases[1] === "1", bases[2] === "1"],
  score: { first, last },
});

// 1回表 a1(1点) → a2 → a3(3アウト) → 1回裏 b1 → 2回表 c1(2点)
const game = gameOf([
  atBat({ id: "a1", before: state(0, "010", 0), after: state(0, "100", 1) }),
  atBat({ id: "a2", before: state(0, "100", 1), after: state(2, "000", 1) }),
  atBat({ id: "a3", before: state(2, "000", 1), after: state(3, "000", 1) }),
  atBat({ id: "b1", half: "bottom", before: state(0, "000", 1), after: state(1, "000", 1) }),
  atBat({ id: "c1", inning: 2, before: state(0, "000", 1), after: state(0, "000", 3) }),
]);

const at = (g: Game, id: string) => {
  const found = g.atBats.find((a) => a.id === id);
  if (!found) throw new Error(id);
  return found;
};
const fix = (atBats: Record<string, AtBatCorrection>): Corrections => ({ players: {}, atBats });

it("得点の修正は差を試合の最後まで引き継ぐ", () => {
  const g = applyCorrections(game, fix({ a1: { after: { score: { first: 2 } } } }));
  expect(at(g, "a1").before.score.first).toBe(0);
  expect(at(g, "a1").after.score.first).toBe(2);
  expect(at(g, "a2").before.score.first).toBe(2);
  expect(at(g, "b1").before.score.first).toBe(2);
  expect(at(g, "c1").after.score.first).toBe(4);
  expect(at(g, "c1").after.score.last).toBe(0);
});

it("後の打席にも得点の修正があれば、そこから新しい差を引き継ぐ", () => {
  const g = applyCorrections(
    game,
    fix({ a1: { after: { score: { first: 2 } } }, a2: { after: { score: { first: 1 } } } }),
  );
  expect(at(g, "a2").before.score.first).toBe(2);
  expect(at(g, "a2").after.score.first).toBe(1);
  expect(at(g, "c1").after.score.first).toBe(3);
});

it("アウトと走者の修正は、同じ回の次の打席の打席前だけに引き継ぐ", () => {
  const g = applyCorrections(
    game,
    fix({ a1: { after: { outs: 1, bases: [false, true, false] } } }),
  );
  expect(at(g, "a1").after).toMatchObject({ outs: 1, bases: [false, true, false] });
  expect(at(g, "a2").before).toMatchObject({ outs: 1, bases: [false, true, false] });
  expect(at(g, "a2").after).toEqual(at(game, "a2").after);
});

it("3アウト目の打席の修正は、次の半回に引き継がない", () => {
  const g = applyCorrections(game, fix({ a3: { after: { bases: [true, true, true] } } }));
  expect(at(g, "b1").before).toMatchObject({ outs: 0, bases: [false, false, false] });
});

it("打者・投手・結果の修正が打席に入る", () => {
  const g = applyCorrections(game, fix({ a1: { batterId: 7, pitcherId: 8, resultCode: 1 } }));
  expect(at(g, "a1")).toMatchObject({ batterId: 7, pitcherId: 8, resultCode: 1 });
});

it("選手名の修正は players に入り、元のデータは変わらない", () => {
  const before = structuredClone(game);
  const g = applyCorrections(game, {
    players: { "3": "改名" },
    atBats: { a1: { after: { outs: 2 } } },
  });
  expect(g.players).toMatchObject({ "3": "改名", "11": "投手一" });
  expect(game).toEqual(before);
});

it("取り込み直しでなくなった打席への修正は無視する", () => {
  expect(applyCorrections(game, fix({ none: { resultCode: 1 } }))).toEqual(game);
});
