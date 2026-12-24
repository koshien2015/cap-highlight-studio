import type { PNG } from "pngjs";

/** 同梱の FFmpeg は文字を描けないので、時刻に使う文字だけを点で持つ（横5、縦7） */
const GLYPHS: Record<string, string> = {
  "0": "01110 10001 10011 10101 11001 10001 01110",
  "1": "00100 01100 00100 00100 00100 00100 01110",
  "2": "01110 10001 00001 00110 01000 10000 11111",
  "3": "01110 10001 00001 00110 00001 10001 01110",
  "4": "00010 00110 01010 10010 11111 00010 00010",
  "5": "11111 10000 11110 00001 00001 10001 01110",
  "6": "00110 01000 10000 11110 10001 10001 01110",
  "7": "11111 00001 00010 00100 01000 01000 01000",
  "8": "01110 10001 10001 01110 10001 10001 01110",
  "9": "01110 10001 10001 01111 00001 00010 01100",
  ".": "00000 00000 00000 00000 00000 01100 01100",
};
const SCALE = 2;

const fill = (png: PNG, x: number, y: number, w: number, h: number, rgb: number[]) => {
  for (let j = y; j < Math.min(y + h, png.height); j++)
    for (let i = x; i < Math.min(x + w, png.width); i++)
      png.data.set([...rgb, 255], (j * png.width + i) * 4);
};

/** 黒い地に黄色で書く */
export const drawText = (png: PNG, text: string, left: number, top: number): void => {
  fill(png, left, top, (text.length * 6 + 1) * SCALE, 9 * SCALE, [0, 0, 0]);
  [...text].forEach((char, n) => {
    GLYPHS[char]?.split(" ").forEach((row, j) =>
      [...row].forEach((dot, i) => {
        if (dot === "1")
          fill(
            png,
            left + (n * 6 + 1 + i) * SCALE,
            top + (j + 1) * SCALE,
            SCALE,
            SCALE,
            [255, 255, 0],
          );
      }),
    );
  });
};
