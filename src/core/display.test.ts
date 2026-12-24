import { describe, expect, it } from "vitest";
import { displayAt, displayAtPosition } from "./display";
import type { Project, Scene } from "./schema";
import { atBat, pitch, projectOf, scene, withScene } from "./testing";

const show = (project: Project, clip: number, time: number) => displayAt(project, "s1", clip, time);
const d = (clip: number, time: number, patch: Partial<Scene> = {}) =>
  show(withScene(patch), clip, time);
const blank = pitch({ sourceId: null, time: null, resultTime: null });

describe("切り替わり", () => {
  it("打席の始まりは打席前の状態", () => {
    expect(d(0, 9)).toEqual({
      pitcherName: "投手一",
      batterName: "打者三",
      orderLabel: "3.",
      pitchType: "",
      scoreFirst: 0,
      scoreLast: 0,
      bases: [false, true, false],
      half: "top",
      inning: 1,
      outs: 1,
      status: "",
      statusKind: "none",
      overridden: [],
    });
  });
  it("投球で球種、判定でカウントが出る", () => {
    expect(d(0, 10)).toMatchObject({ status: "", pitchType: "Cutter" });
    expect(d(0, 11)).toMatchObject({ status: "1-0", statusKind: "count", pitchType: "Cutter" });
  });
  it("次の範囲で球種が消え、最後の判定で結果と打席後の状態に変わる", () => {
    expect(d(1, 18)).toMatchObject({ status: "1-0", pitchType: "" });
    expect(d(1, 20.5)).toMatchObject({ status: "1-0", pitchType: "Cutter", scoreFirst: 0 });
    expect(d(1, 21)).toMatchObject({
      status: "2BH",
      statusKind: "result",
      scoreFirst: 1,
      bases: [false, true, false],
    });
  });
  it("3アウトでは走者を消す", () => {
    const after = {
      outs: 3,
      bases: [true, true, true] as [boolean, boolean, boolean],
      score: { first: 0, last: 0 },
    };
    expect(show(projectOf([scene()], [atBat({ after })]), 1, 22)).toMatchObject({
      outs: 3,
      bases: [false, false, false],
    });
  });
  it("投球のない場面は打席前のまま", () => {
    expect(d(0, 12, { pitches: [] })).toMatchObject({ status: "", scoreFirst: 0 });
  });
});

describe("カウント", () => {
  it("範囲に入っていない投球も数える", () => {
    expect(d(0, 18, { clips: [{ sourceId: "v1", in: 18, out: 26 }] }).status).toBe("1-0");
  });
  it("開始カウントから数える", () => {
    expect(d(0, 9, { startCount: { ball: 3, strike: 2 } })).toMatchObject({
      status: "3-2",
      statusKind: "count",
    });
  });
  it("時刻が前後して入力されても時刻順に数える", () => {
    const pitches = [
      pitch({ time: 20, resultTime: 21 }),
      pitch({ time: 10, resultTime: 11, call: "swing" }),
    ];
    expect(d(1, 18, { pitches }).status).toBe("0-1");
  });
  it("時刻のない投球は次の投球の前に済んだものとする", () => {
    expect(d(1, 18, { pitches: [blank, pitch({ time: 20, resultTime: 21 })] }).status).toBe("1-0");
  });
  it("時刻のない投球が間にあっても、前の球の判定と同時には進まない", () => {
    const pitches = [pitch(), blank, pitch({ time: 20, resultTime: 21 })];
    expect(d(0, 12, { pitches }).status).toBe("1-0");
    expect(d(1, 18, { pitches }).status).toBe("2-0");
  });
  it("別の動画に分かれていても順に数える", () => {
    const patch = {
      clips: [{ sourceId: "v2", in: 0, out: 5 }],
      pitches: [
        pitch({ time: 90, resultTime: 91 }),
        pitch({ sourceId: "v2", time: 3, resultTime: 4 }),
      ],
    };
    expect(d(0, 1, patch).status).toBe("1-0");
  });
});

describe("修正", () => {
  it("途中の進塁の修正は打席結果で終わる", () => {
    const overrides: Scene["overrides"] = [
      { from: { at: "result", n: 1 }, field: "bases", value: [false, false, true] },
    ];
    expect(d(0, 10.5, { overrides })).toMatchObject({
      bases: [false, true, false],
      overridden: [],
    });
    expect(d(0, 12, { overrides })).toMatchObject({
      bases: [false, false, true],
      overridden: ["bases"],
    });
    expect(d(1, 21, { overrides })).toMatchObject({ bases: [false, true, false], overridden: [] });
  });
  it("打席結果の時点からの修正は残る", () => {
    const overrides: Scene["overrides"] = [
      { from: { at: "result", n: 2 }, field: "scoreFirst", value: 5 },
    ];
    expect(d(1, 21, { overrides })).toMatchObject({ scoreFirst: 5, overridden: ["scoreFirst"] });
  });
  it("名前と打順の修正は打席の終わりまで続く", () => {
    const overrides: Scene["overrides"] = [
      { from: { at: "start" }, field: "orderLabel", value: "PH." },
    ];
    expect(d(1, 22, { overrides }).orderLabel).toBe("PH.");
  });
  it("後の修正を優先する", () => {
    const overrides: Scene["overrides"] = [
      { from: { at: "start" }, field: "outs", value: 0 },
      { from: { at: "pitch", n: 1 }, field: "outs", value: 2 },
    ];
    expect(d(0, 9, { overrides }).outs).toBe(0);
    expect(d(0, 10, { overrides }).outs).toBe(2);
  });
  it("試合全体の修正と球種の文字の変更が効く", () => {
    const p = {
      ...projectOf(),
      corrections: { players: { "3": "改名" }, atBats: {} },
      pitchTypeLabels: { "9": "カット" },
    };
    expect(show(p, 0, 10)).toMatchObject({ batterName: "改名", pitchType: "カット" });
  });
});

it("範囲の外でも、動画の位置から表示を求められる", () => {
  const at = (time: number) => displayAtPosition(projectOf(), "s1", { sourceId: "v1", time });
  expect(at(15)).toMatchObject({ status: "1-0", pitchType: "Cutter" });
  expect(at(18)).toMatchObject({ status: "1-0", pitchType: "" });
  expect(at(50)).toMatchObject({ status: "2BH", scoreFirst: 1 });
});
