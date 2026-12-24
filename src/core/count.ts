import type { Call } from "./schema";

export type Count = { ball: number; strike: number };

/** scoresheet の judgeCount と同じ数え方。ファウルは2ストライクまで、ボークと打球は数えない */
export const countAfter = (start: Count, calls: readonly Call[]): Count => {
  const count = { ...start };
  for (const call of calls) {
    if (call === "ball") count.ball += 1;
    else if (call === "called" || call === "swing") count.strike += 1;
    else if (call === "foul" && count.strike < 2) count.strike += 1;
  }
  return count;
};
