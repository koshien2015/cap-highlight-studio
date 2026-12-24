import { z } from "zod";
import type { Game } from "../core/schema";
import { convertGame, usedPlayerIds } from "./convert";

export const API_BASE = "https://jcbl-score.com/scoresheet/api/v1";
const TIMEOUT_MS = 15_000;

const runner = z.number().nullish();
const counter = z.number().nullish();

const dataRow = z
  .array(
    z
      .object({
        result: z.number().nullish(),
        player_id: z.number(),
        pitcher_id: z.number().nullish(),
        pb: counter,
        wp: counter,
        bk: counter,
      })
      .nullable(),
  )
  .nullable();

const sideResult = z.object({
  /** 打席前の状態。row と col は1始まり */
  situations: z.array(
    z.object({
      row: z.number(),
      col: z.number(),
      inning: z.number(),
      out_count: z.number(),
      first: runner,
      second: runner,
      third: runner,
      my_team_run: z.number(),
    }),
  ),
  /** 打席後の状態。添字は0始まり */
  cells: z.array(
    z
      .array(
        z
          .object({
            out: z.number(),
            first: runner,
            second: runner,
            third: runner,
            currentTotal: z.number(),
          })
          .nullable(),
      )
      .nullable(),
  ),
});

export const rawGameSchema = z.object({
  game: z.object({
    game_id: z.string(),
    game_date: z.string(),
    name: z.string().nullish(),
    first_team_name: z.string().nullish(),
    last_team_name: z.string().nullish(),
  }),
  members: z.array(z.object({ player_id: z.number(), name: z.string() })),
  status: z.object({
    first_data: z.array(dataRow),
    last_data: z.array(dataRow),
    first_results: sideResult,
    last_results: sideResult,
  }),
  pitches: z.array(
    z.object({
      row: z.number().nullish(),
      col: z.number().nullish(),
      row_number: z.number(),
      col_number: z.number(),
      is_first: z.number(),
      type: z.number().nullish(),
      count: z.number(),
      batting: z.coerce.number(),
      pb: counter,
      wp: counter,
      bk: counter,
    }),
  ),
  players: z.array(z.object({ id: z.number(), name: z.string().nullish() })),
});
export type RawGame = z.infer<typeof rawGameSchema>;

export type ImportResult =
  | { ok: true; game: Game; teams: { first: string; last: string } }
  | { ok: false; reason: "not-found" | "unavailable" | "unexpected"; message: string };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export const parseGameUrl = (input: string): string | null => {
  const text = input.trim();
  const match =
    new RegExp(`^(${UUID})$`, "i").exec(text) ??
    new RegExp(`/game/(${UUID})(?:[/?#]|$)`, "i").exec(text);
  return match?.[1]?.toLowerCase() ?? null;
};

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

export const fetchGame = async (
  gameId: string,
  fetchFn: typeof fetch = fetch,
): Promise<ImportResult> => {
  const get = async (path: string): Promise<unknown> => {
    const response = await fetchFn(`${API_BASE}${path}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new HttpError(response.status);
    return response.json();
  };
  try {
    // 試合がなければここで終わる。残りは試合があるときだけ読む
    const game = await get(`/game/${gameId}`);
    const [members, status, pitches] = await Promise.all([
      get(`/game_member/${gameId}`),
      get(`/status/${gameId}`),
      get(`/pitching_detail/${gameId}/detail`),
    ]);
    const parsed = rawGameSchema.safeParse({ game, members, status, pitches, players: [] });
    if (!parsed.success) return unexpected();

    const known = new Set(parsed.data.members.map((m) => m.player_id));
    if (usedPlayerIds(parsed.data).some((id) => !known.has(id))) {
      const players = rawGameSchema.shape.players.safeParse(await get("/player/list"));
      if (!players.success) return unexpected();
      parsed.data.players = players.data;
    }
    return { ok: true, ...convertGame(parsed.data, new Date()) };
  } catch (error) {
    if (error instanceof HttpError && error.status === 404)
      return {
        ok: false,
        reason: "not-found",
        message: "試合が見つかりません。URL と、公開の試合かどうかを確かめてください",
      };
    if (error instanceof SyntaxError) return unexpected();
    return {
      ok: false,
      reason: "unavailable",
      message: "scoresheet に接続できません。時間をおいてやり直してください",
    };
  }
};

const unexpected = (): ImportResult => ({
  ok: false,
  reason: "unexpected",
  message: "scoresheet の応答が想定と違うため、取り込めませんでした",
});
