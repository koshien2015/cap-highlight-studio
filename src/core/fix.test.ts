import { expect, it } from "vitest";
import { fixGame, fixScene, resetField, fromAt, isFixed, isOverAt } from "./fix";
import { displayAtPosition } from "./display";
import type { Project } from "./schema";
import { atBat, projectOf, scene } from "./testing";

const two = () =>
  projectOf(
    [scene(), scene({ id: "s2", atBatId: "first-1-4" })],
    [
      atBat(),
      atBat({
        id: "first-1-4",
        order: 4,
        before: { outs: 1, bases: [false, true, false], score: { first: 1, last: 0 } },
      }),
    ],
  );
const at = (time: number) => ({ sourceId: "v1", time });
const show = (p: Project, id: string, time: number) => displayAtPosition(p, id, at(time));

it("このシーンだけの修正は、今までで一番後の出来事から効く", () => {
  const from = (time: number) => fromAt(projectOf(), scene(), at(time));
  expect([from(9), from(10.5), from(12), from(22)]).toEqual([
    { at: "start" },
    { at: "pitch", n: 1 },
    { at: "result", n: 1 },
    { at: "result", n: 2 },
  ]);
  expect([
    isOverAt(projectOf(), scene(), at(20.5)),
    isOverAt(projectOf(), scene(), at(21)),
  ]).toEqual([false, true]);
});
it("試合全体で得点を直すと、後のシーンの表示も変わる", () => {
  const p = fixGame(two(), "s1", { field: "scoreFirst", value: 3 });
  expect([show(p, "s1", 22).scoreFirst, show(p, "s2", 9).scoreFirst]).toEqual([3, 3]);
});
it("このシーンだけで直すと、他のシーンは変わらない", () => {
  const p = fixScene(two(), "s1", at(22), { field: "scoreFirst", value: 3 });
  expect([show(p, "s1", 22).scoreFirst, show(p, "s2", 9).scoreFirst]).toEqual([3, 1]);
});
it("後の場面を直してから前の場面を直しても、後の修正が残る", () => {
  let p = fixScene(projectOf(), "s1", at(12), { field: "outs", value: 2 });
  p = fixScene(p, "s1", at(9), { field: "outs", value: 0 });
  expect([show(p, "s1", 9).outs, show(p, "s1", 12).outs]).toEqual([0, 2]);
});
it("同じ場面で直し直すと、置き換わる", () => {
  let p = fixScene(projectOf(), "s1", at(9), { field: "outs", value: 2 });
  p = fixScene(p, "s1", at(9), { field: "outs", value: 0 });
  expect(p.scenes[0]?.overrides).toHaveLength(1);
});
it("選手名は全シーンに効く。元に戻すと取り込んだ値に戻る", () => {
  let p = fixGame(two(), "s1", { field: "batterName", value: "新しい名" });
  expect(show(p, "s2", 9).batterName).toBe("新しい名");
  p = resetField(p, "s1", at(9), "batterName");
  expect(p.corrections).toEqual(two().corrections);
});
it("元に戻すと、見えている修正から順に消え、他の修正は残る", () => {
  let p = fixGame(two(), "s1", { field: "scoreFirst", value: 3 });
  p = fixGame(p, "s1", { field: "outs", value: 2 });
  p = fixScene(p, "s1", at(22), { field: "scoreFirst", value: 5 });
  p = resetField(p, "s1", at(22), "scoreFirst");
  expect(show(p, "s1", 22)).toMatchObject({ scoreFirst: 3, outs: 2 });
  p = resetField(p, "s1", at(22), "scoreFirst");
  expect(show(p, "s1", 22)).toMatchObject({ scoreFirst: 1, outs: 2 });
});
it("打者と投手と結果を、選び直せる", () => {
  let p = fixGame(projectOf(), "s1", { field: "batterId", value: 11 });
  p = fixGame(p, "s1", { field: "pitcherId", value: 3 });
  p = fixGame(p, "s1", { field: "resultCode", value: 8 });
  expect(show(p, "s1", 22)).toMatchObject({
    batterName: "投手一",
    pitcherName: "打者三",
    status: "HR",
  });
  p = resetField(p, "s1", at(22), "batterName");
  expect(show(p, "s1", 22)).toMatchObject({ batterName: "打者三", pitcherName: "打者三" });
});
it("打席の途中で元に戻しても、結果の後の試合全体の修正は消えない", () => {
  let p = fixGame(two(), "s1", { field: "scoreFirst", value: 7 });
  p = fixScene(p, "s1", at(9), { field: "scoreFirst", value: 5 });
  expect(isFixed(p, "s1", at(9), "scoreFirst")).toBe(true);
  p = resetField(p, "s1", at(9), "scoreFirst");
  expect([
    show(p, "s1", 9).scoreFirst,
    show(p, "s1", 22).scoreFirst,
    show(p, "s2", 9).scoreFirst,
  ]).toEqual([0, 7, 7]);
  expect([isFixed(p, "s1", at(9), "scoreFirst"), isFixed(p, "s1", at(22), "scoreFirst")]).toEqual([
    false,
    true,
  ]);
  expect(resetField(p, "s1", at(9), "scoreFirst")).toEqual(p);
});
it("結果の後で元に戻しても、もう効いていない途中の修正は消えない", () => {
  let p = fixScene(projectOf(), "s1", at(9), { field: "outs", value: 2 });
  p = fixGame(p, "s1", { field: "outs", value: 0 });
  p = resetField(p, "s1", at(22), "outs");
  expect([show(p, "s1", 9).outs, show(p, "s1", 22).outs]).toEqual([2, 1]);
});
