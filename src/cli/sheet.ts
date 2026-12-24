import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import type { Source } from "../core/schema";
import { RejectedError } from "../server/errors";
import { runFf } from "../server/ffmpeg";
import { drawText } from "./font";

/** 画面全体を1としたときの、切り抜く範囲 */
export type Crop = { x: number; y: number; width: number; height: number };
type Video = Pick<Source, "path" | "fps" | "duration" | "width" | "height">;

/** AI が読み込むときに縮められない大きさに収める */
const MAX_HEIGHT = 1700;
const PARALLEL = 6;

export const parseCrop = (text: string): Crop => {
  const values = text
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [x = NaN, y = NaN, width = NaN, height = NaN] = values;
  const isInside =
    x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= 1.0001 && y + height <= 1.0001;
  if (values.length !== 4 || !isInside)
    throw new RejectedError(
      "--crop は、左,上,幅,高さ を画面に対する割合（0〜1）で指定してください",
    );
  return { x, y, width, height };
};

const FULL: Crop = { x: 0, y: 0, width: 1, height: 1 };

/** rows の1行を画像の1行にして、時刻入りで並べる。長くなるときは複数の画像に分ける */
export const makeSheets = async (
  video: Video,
  rows: readonly (readonly number[])[],
  { width, crop = FULL }: { width: number; crop?: Crop },
): Promise<PNG[]> => {
  const px = (ratio: number, size: number) => Math.round(ratio * size);
  const area = {
    w: Math.max(2, px(crop.width, video.width)),
    h: Math.max(2, px(crop.height, video.height)),
    x: px(crop.x, video.width),
    y: px(crop.y, video.height),
  };
  const height = Math.round((width * area.h) / area.w);
  const columns = Math.max(...rows.map((r) => r.length));
  const perSheet = Math.max(1, Math.floor(MAX_HEIGHT / height));
  const sheets = Array.from({ length: Math.ceil(rows.length / perSheet) }, (_, i) => {
    const count = Math.min(perSheet, rows.length - i * perSheet);
    const png = new PNG({ width: columns * width, height: count * height });
    for (let p = 3; p < png.data.length; p += 4) png.data[p] = 255;
    return png;
  });

  const dir = await mkdtemp(path.join(tmpdir(), "cap-sheet-"));
  const grab = async (time: number, name: string): Promise<PNG | null> => {
    if (time < 0 || time > video.duration) return null;
    const out = path.join(dir, `${name}.png`);
    await runFf("ffmpeg", [
      "-y",
      // 先頭が0秒でない動画でも、編集データと同じ時刻で探す
      "-seek_timestamp",
      "1",
      "-ss",
      // 指定した時刻以降で最初のコマが出るので、半コマ手前を指定する
      Math.max(0, time - 0.5 / video.fps).toFixed(4),
      "-i",
      video.path,
      "-frames:v",
      "1",
      "-vf",
      `crop=${area.w}:${area.h}:${area.x}:${area.y},scale=${width}:${height}`,
      out,
    ]);
    // 動画の終わりでは、コマが出ないことがある
    return readFile(out).then(PNG.sync.read, () => null);
  };
  const cells = rows.flatMap((times, row) => times.map((time, column) => ({ time, row, column })));
  const work = async () => {
    for (let cell = cells.shift(); cell; cell = cells.shift()) {
      const { time, row, column } = cell;
      const sheet = sheets[Math.floor(row / perSheet)];
      const image = await grab(time, `${row}-${column}`);
      if (!sheet || !image) continue;
      const top = (row % perSheet) * height;
      PNG.bitblt(image, sheet, 0, 0, width, height, column * width, top);
      drawText(sheet, String(Math.round(time * 100) / 100), column * width, top);
    }
  };
  try {
    await Promise.all(Array.from({ length: PARALLEL }, work));
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
  return sheets;
};

/** JPEG で保存して、保存先を返す */
export const saveSheets = async (sheets: PNG[], base: string): Promise<string[]> => {
  await mkdir(path.dirname(base), { recursive: true });
  return Promise.all(
    sheets.map(async (sheet, i) => {
      const file = `${base}${sheets.length > 1 ? `-${i + 1}` : ""}`;
      await writeFile(`${file}.png`, PNG.sync.write(sheet));
      await runFf("ffmpeg", ["-y", "-i", `${file}.png`, "-q:v", "3", `${file}.jpg`]);
      await rm(`${file}.png`);
      return `${file}.jpg`;
    }),
  );
};
