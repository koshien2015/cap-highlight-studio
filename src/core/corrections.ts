import type { AtBat, BaseState, Corrections, Game } from "./schema";

const SIDES = ["first", "last"] as const;

/** 試合全体の修正を反映する。得点の差は試合の最後まで、アウトと走者は同じ半回の次の打席前にだけ引き継ぐ */
export const applyCorrections = (game: Game, corrections: Corrections): Game => {
  const delta = { first: 0, last: 0 };
  let carry: { half: AtBat["half"]; inning: number; state: Partial<BaseState> } | null = null;

  const shift = (state: BaseState): BaseState => ({
    ...state,
    score: {
      first: Math.max(0, state.score.first + delta.first),
      last: Math.max(0, state.score.last + delta.last),
    },
  });

  const atBats = game.atBats.map((original): AtBat => {
    const fix = corrections.atBats[original.id];
    const carried: Partial<BaseState> =
      carry && carry.half === original.half && carry.inning === original.inning ? carry.state : {};
    carry = null;
    const before = { ...shift(original.before), ...carried };
    const after = shift(original.after);
    if (!fix) return { ...original, before, after };

    for (const side of SIDES) {
      const value = fix.after?.score?.[side];
      if (value === undefined) continue;
      delta[side] = value - original.after.score[side];
      after.score[side] = value;
    }
    const state: Partial<BaseState> = {};
    if (fix.after?.outs !== undefined) state.outs = fix.after.outs;
    if (fix.after?.bases) state.bases = fix.after.bases;
    Object.assign(after, state);
    if (after.outs < 3) carry = { half: original.half, inning: original.inning, state };

    return {
      ...original,
      batterId: fix.batterId ?? original.batterId,
      pitcherId: fix.pitcherId ?? original.pitcherId,
      resultCode: fix.resultCode ?? original.resultCode,
      before,
      after,
    };
  });

  return { ...game, players: { ...game.players, ...corrections.players }, atBats };
};
