import { RESULT_LABELS } from "./labels";
import type { AtBat, Game } from "./schema";

export const inningText = ({ inning, half }: Pick<AtBat, "inning" | "half">) =>
  `${inning}回${half === "top" ? "表" : "裏"}`;
export const resultText = (atBat: AtBat) => RESULT_LABELS[atBat.resultCode ?? 0] ?? "結果なし";
export const batterText = (game: Game, atBat: AtBat) =>
  game.players[String(atBat.batterId)] || "名前なし";
/** 1:23.4 の形 */
export const timeText = (seconds: number): string => {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, "0")}`;
};
