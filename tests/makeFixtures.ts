import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import { runFf } from "../src/server/ffmpeg";

export type Rgb = [number, number, number];
const BITS = 10;

/** コマの番号を、10本の白黒の縦じま（2進数）で表す。色の変換に左右されずに読み取れる */
const stripe = (index: number, x: number, width: number): number =>
  (index >> Math.floor((x * BITS) / width)) & 1 ? 235 : 16;

export const pixel = (png: PNG, x: number, y: number): Rgb => {
  const i = (y * png.width + x) * 4;
  return [png.data[i] ?? 0, png.data[i + 1] ?? 0, png.data[i + 2] ?? 0];
};

/** 画像の、指定した長方形に映っているコマの番号を読み取る */
export const readFrameIndex = (
  png: PNG,
  area = { x: 0, y: 0, width: png.width, height: png.height },
): number => {
  let index = 0;
  for (let bit = 0; bit < BITS; bit++) {
    const x = Math.floor(area.x + ((bit + 0.5) * area.width) / BITS);
    const [, g] = pixel(png, x, Math.floor(area.y + area.height * 0.4));
    if (g > 125) index |= 1 << bit;
  }
  return index;
};

type Options = {
  frames?: number;
  fps?: number;
  width?: number;
  height?: number;
  audio?: boolean;
  variable?: boolean;
  rotate?: number;
  /** 先頭のコマの時刻（秒） */
  offset?: number;
};

export const makeVideo = async (out: string, options: Options = {}): Promise<string> => {
  const {
    frames = 60,
    fps = 30,
    width = 320,
    height = 180,
    audio = true,
    variable = false,
    rotate = 0,
    offset = 0,
  } = options;
  const dir = await mkdtemp(path.join(tmpdir(), "cap-fixture-"));
  try {
    await Promise.all(
      Array.from({ length: frames }, async (_, i) => {
        const png = new PNG({ width, height });
        for (let p = 0; p < width * height; p++) {
          const v = stripe(i, p % width, width);
          png.data.set([v, v, v, 255], p * 4);
        }
        await writeFile(path.join(dir, `${i}.png`), PNG.sync.write(png));
      }),
    );
    // コマ間隔が一定でない動画は、0.04秒と0.08秒を交互にする（連結は0.04秒単位でしか指定できない）
    const list = path.join(dir, "list.txt");
    await writeFile(
      list,
      ["ffconcat version 1.0"]
        .concat(
          Array.from(
            { length: frames },
            (_, i) => `file '${i}.png'\nduration ${i % 2 === 0 ? 0.04 : 0.08}`,
          ),
        )
        .join("\n"),
    );
    const total = variable ? frames * 0.06 : frames / fps;
    const input = variable
      ? ["-f", "concat", "-safe", "0", "-i", list]
      : ["-framerate", String(fps), "-start_number", "0", "-i", path.join(dir, "%d.png")];
    const encoded = path.join(dir, "encoded.mp4");
    await runFf("ffmpeg", [
      "-y",
      ...input,
      ...(audio ? ["-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000"] : []),
      "-t",
      total.toFixed(4),
      ...(variable ? ["-fps_mode", "vfr", "-enc_time_base", "1/90000"] : ["-r", String(fps)]),
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "10",
      ...(audio ? ["-c:a", "aac"] : []),
      encoded,
    ]);
    await mkdir(path.dirname(out), { recursive: true });
    if (rotate)
      await runFf("ffmpeg", [
        "-y",
        "-display_rotation",
        String(rotate),
        "-i",
        encoded,
        "-c",
        "copy",
        out,
      ]);
    else if (offset)
      await runFf("ffmpeg", ["-y", "-itsoffset", String(offset), "-i", encoded, "-c", "copy", out]);
    else await copyFile(encoded, out);
    return out;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};
