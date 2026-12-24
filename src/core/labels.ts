/** scoresheet の lib/constants/results.ts と同じ番号と略称 */
export const RESULT_LABELS: Record<number, string> = {
  1: "K",
  2: "BB",
  3: "G",
  4: "F",
  5: "1BH",
  6: "2BH",
  7: "3BH",
  8: "HR",
  9: "E",
  10: "DP",
  11: "ꓘ'",
  12: "DB",
  13: "2BE",
  14: "3BE",
  15: "IF",
  16: "IP",
  17: "IB",
};

/** scoresheet の lib/constants/breakingBall.ts の番号に対応する英語表記 */
export const DEFAULT_PITCH_TYPE_LABELS: Record<string, string> = {
  "0": "Straight",
  "1": "Curve",
  "2": "Slider",
  "3": "Sinker",
  "4": "Shoot",
  "5": "Fork",
  "6": "Changeup",
  "7": "",
  "8": "Rise",
  "9": "Cutter",
  "10": "V-Slider",
  "11": "Knuckle",
  "12": "Two-seam",
};
