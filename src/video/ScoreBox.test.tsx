// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { ScoreDisplay } from "../core/display";
import { fitScale } from "./fit";
import { ScoreBox } from "./ScoreBox";

const display: ScoreDisplay = {
  pitcherName: "投手一",
  batterName: "打者三",
  orderLabel: "3.",
  pitchType: "Cutter",
  scoreFirst: 1,
  scoreLast: 0,
  bases: [false, true, false],
  half: "top",
  inning: 1,
  outs: 1,
  status: "1-0",
  statusKind: "count",
  overridden: [],
};
const teams = {
  first: { name: "先攻", shortName: "先", color: "#a000ff" },
  last: { name: "後攻", shortName: "後", color: "#00a8ff" },
};
const show = (patch: Partial<ScoreDisplay> = {}) =>
  render(<ScoreBox display={{ ...display, ...patch }} teams={teams} />).container;
const on = (c: HTMLElement) =>
  [...c.querySelectorAll("[data-base]")]
    .filter((e) => e.getAttribute("data-on") === "true")
    .map((e) => e.getAttribute("data-base"));

afterEach(cleanup);

const lit = (c: HTMLElement) =>
  ["ball", "strike", "out"].map(
    (kind) => c.querySelectorAll(`[data-dot=${kind}][data-on=true]`).length,
  );
const badge = (c: HTMLElement) => {
  const e = c.querySelector("[data-kind]");
  return e && [e.getAttribute("data-kind"), e.textContent];
};

it("回、名前、球種、得点が出る", () => {
  const c = show();
  for (const text of ["1回表", "投手一", "3.打者三", "Cutter", "先", "後"])
    expect(screen.getByText(text)).toBeTruthy();
  expect(c.querySelector("[data-part=score-first]")?.textContent).toBe("1");
  expect(c.querySelector("[data-part=score-last]")?.textContent).toBe("0");
});
it("裏は回ウラになり、攻撃側に印が付く", () => {
  const c = show({ half: "bottom", inning: 6 });
  expect(screen.getByText("6回ウラ")).toBeTruthy();
  expect(c.querySelector("[data-offence=true]")?.textContent).toContain("後");
});
it("いる塁だけが点く", () => {
  expect(on(show())).toEqual(["second"]);
});
it("カウントとアウトの数だけランプが点く", () => {
  expect(lit(show({ status: "3-2", outs: 2 }))).toEqual([3, 2, 2]);
  cleanup();
  expect(lit(show({ status: "", statusKind: "none", outs: 0 }))).toEqual([0, 0, 0]);
});
it("結果が出たら文字で出し、ボールとストライクは消える", () => {
  const c = show({ status: "2BH", statusKind: "result", outs: 1 });
  expect(badge(c)).toEqual(["result", "2BH"]);
  expect(lit(c)).toEqual([0, 0, 1]);
});
it("カウントはランプだけで、数字の形でない文字はそのまま出す", () => {
  expect(badge(show())).toBeNull();
  cleanup();
  expect(badge(show({ status: "タイム" }))).toEqual(["count", "タイム"]);
});
it("長い名前だけ横に縮める", () => {
  expect(fitScale("改名", 40, 200)).toBe(1);
  expect(fitScale("とても長い名前の選手", 40, 200)).toBeCloseTo(0.5);
});
