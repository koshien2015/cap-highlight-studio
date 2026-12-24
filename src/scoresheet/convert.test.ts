import { describe, expect, it } from "vitest";
import { gameSchema, type Game } from "../core/schema";
import { convertGame } from "./convert";
import { rawGameSchema } from "./api";
import { fixtures, type Fixture } from "./testing";

const raw = (f: Fixture) => rawGameSchema.parse({ ...structuredClone(f), players: [] });
const convert = (f: Fixture) => convertGame(raw(f), new Date("2026-12-24T00:00:00Z"));
const last = (g: Game) => {
  const found = g.atBats.at(-1);
  if (!found) throw new Error("打席がない");
  return found;
};

describe.each(Object.entries(fixtures))("%s", (_name, fixture) => {
  const { game, teams } = convert(fixture);

  it("編集データの形に合う", () => expect(gameSchema.safeParse(game).success).toBe(true));

  it("打席前の両チームの得点が、直前の打席の打席後と一致する", () => {
    game.atBats.forEach((a, i) => {
      expect(a.before.score).toEqual(game.atBats[i - 1]?.after.score ?? { first: 0, last: 0 });
    });
  });

  it("最後の得点が試合の得点と一致する", () => {
    expect(last(game).after.score).toEqual({
      first: fixture.game.first_run,
      last: fixture.game.last_run,
    });
  });

  it("回と表裏の順に並び、id が重複しない", () => {
    const keys = game.atBats.map((a) => a.inning * 2 + (a.half === "top" ? 0 : 1));
    expect(keys).toEqual([...keys].sort((a, b) => a - b));
    expect(new Set(game.atBats.map((a) => a.id)).size).toBe(game.atBats.length);
  });

  it("各半回の最初の打席は0アウト走者なし", () => {
    const starts = game.atBats.filter((a, i) => game.atBats[i - 1]?.half !== a.half);
    for (const a of starts)
      expect(a.before).toMatchObject({ outs: 0, bases: [false, false, false] });
  });

  it("チーム名の改行を除く", () =>
    expect(teams).toEqual({ first: "先攻チーム", last: "後攻チーム" }));
});

it("最初の打席は1回表、0アウト走者なし", () => {
  expect(convert(fixtures.withoutPitches).game.atBats[0]).toMatchObject({
    id: "first-1-1",
    half: "top",
    inning: 1,
    turn: 1,
    order: 1,
    before: { outs: 0, bases: [false, false, false] },
  });
});

it("暴投・捕逸・ボークのある打席に印が付く", () => {
  const { game } = convert(fixtures.withoutPitches);
  // 先攻4番の1巡目に暴投がある
  expect(game.atBats.filter((a) => a.hasAdvance).map((a) => a.id)).toContain("first-1-4");
  expect(game.atBats.find((a) => a.id === "first-1-4")?.advanceCount).toBeGreaterThan(0);
  const data = raw(fixtures.withoutPitches);
  const cell = data.status.first_data[0]?.[0];
  if (cell) cell.bk = 1;
  expect(convertGame(data, new Date()).game.atBats[0]?.hasAdvance).toBe(true);
});

it("1球入力を投球の順に取り込み、コースからボールとストライクを分ける", () => {
  const { game } = convert(fixtures.withPitches);
  const second = game.atBats.find((a) => a.id === "first-1-2");
  expect(second?.importedPitches.slice(0, 2)).toEqual([
    { call: "ball", type: 0, advance: true },
    { call: "swing", type: 0, advance: false },
  ]);
  const total = game.atBats.reduce((n, a) => n + a.importedPitches.length, 0);
  expect(total).toBe(fixtures.withPitches.pitches.length);
});

it("結果が未入力の打席は null になり、打席後は打席前と同じ", () => {
  const data = raw(fixtures.withoutPitches);
  const cell = data.status.first_data[0]?.[0];
  if (!cell) throw new Error("打席がない");
  cell.result = 0;
  cell.pitcher_id = 0;
  const row = data.status.first_results.cells[0];
  if (row) row[0] = null;
  const first = convertGame(data, new Date()).game.atBats[0];
  expect(first).toMatchObject({ resultCode: null, pitcherId: null });
  expect(first?.after).toEqual(first?.before);
});
