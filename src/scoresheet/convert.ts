import type { AtBat, Bases, Call, Game, ImportedPitch, Score } from "../core/schema";
import type { RawGame } from "./api";

type RawPitch = RawGame["pitches"][number];
type Runners = { first?: number | null; second?: number | null; third?: number | null };

const oneLine = (text: string | null | undefined) => (text ?? "").replace(/[\r\n]+/g, "").trim();
const toBases = (r: Runners): Bases => [Boolean(r.first), Boolean(r.second), Boolean(r.third)];
const countAdvances = (r: { wp?: number | null; pb?: number | null; bk?: number | null }) =>
  (r.wp ?? 0) + (r.pb ?? 0) + (r.bk ?? 0);
const inZone = (n: number | null | undefined) => n != null && n >= 1 && n <= 3;

/** scoresheet の投球結果（batting）の番号から */
const toCall = ({ batting, row, col }: RawPitch): Call => {
  switch (batting) {
    case 7:
      return "foul";
    case 8:
    case 11:
      return "swing";
    case 9:
      return inZone(row) && inZone(col) ? "called" : "ball";
    case 12:
      return "ball";
    case 17:
      return "balk";
    default:
      return "inPlay";
  }
};

export const usedPlayerIds = ({ status }: RawGame): number[] => {
  const cells = [...status.first_data, ...status.last_data].flatMap((row) => row ?? []);
  return [...new Set(cells.flatMap((c) => (c ? [c.player_id, c.pitcher_id ?? 0] : [])))].filter(
    (id) => id > 0,
  );
};

export const convertGame = (
  raw: RawGame,
  now: Date,
): { game: Game; teams: { first: string; last: string } } => {
  const names = new Map<number, string>(raw.players.map((p) => [p.id, oneLine(p.name)]));
  for (const m of raw.members) names.set(m.player_id, oneLine(m.name));
  const players = Object.fromEntries(
    usedPlayerIds(raw).map((id) => [String(id), names.get(id) ?? ""]),
  );

  const importedPitches = (isFirst: boolean, turn: number, order: number): ImportedPitch[] =>
    raw.pitches
      .filter(
        (p) => (p.is_first === 1) === isFirst && p.col_number === turn && p.row_number === order,
      )
      .sort((a, b) => a.count - b.count)
      .map((p) => ({ call: toCall(p), type: p.type ?? null, advance: countAdvances(p) > 0 }));

  const { status } = raw;
  const sides = [
    { side: "first", half: "top", data: status.first_data, results: status.first_results },
    { side: "last", half: "bottom", data: status.last_data, results: status.last_results },
  ] as const;

  // 同じ半回の中は situations の順。sort は順序を保つ
  const entries = sides
    .flatMap((s, i) =>
      s.results.situations.map((situation) => ({ ...s, situation, key: situation.inning * 2 + i })),
    )
    .sort((a, b) => a.key - b.key);

  const score: Score = { first: 0, last: 0 };
  const atBats: AtBat[] = [];
  for (const { side, half, data, results, situation } of entries) {
    const { row: order, col: turn } = situation;
    const cell = data[order - 1]?.[turn - 1];
    if (!cell) continue;
    const before = {
      outs: situation.out_count,
      bases: toBases(situation),
      score: { ...score, [side]: situation.my_team_run },
    };
    const result = results.cells[order - 1]?.[turn - 1];
    const after = result
      ? {
          outs: result.out,
          bases: toBases(result),
          score: { ...score, [side]: result.currentTotal },
        }
      : structuredClone(before);
    score[side] = after.score[side];
    atBats.push({
      id: `${side}-${turn}-${order}`,
      half,
      inning: situation.inning,
      turn,
      order,
      batterId: cell.player_id,
      pitcherId: cell.pitcher_id || null,
      resultCode: cell.result || null,
      before,
      after,
      hasAdvance: countAdvances(cell) > 0,
      advanceCount: countAdvances(cell),
      importedPitches: importedPitches(side === "first", turn, order),
    });
  }

  return {
    game: {
      gameId: raw.game.game_id,
      fetchedAt: now.toISOString(),
      title: oneLine(raw.game.name),
      date: raw.game.game_date.slice(0, 10),
      players,
      atBats,
    },
    teams: { first: oneLine(raw.game.first_team_name), last: oneLine(raw.game.last_team_name) },
  };
};
