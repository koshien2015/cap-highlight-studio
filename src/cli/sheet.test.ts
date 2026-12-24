import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { makeVideo, pixel, readFrameIndex } from "../../tests/makeFixtures";
import { probe } from "../server/media";
import { makeSheets, parseCrop } from "./sheet";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });
let dir = "";
const source = async (name: string, offset = 0) =>
  probe(await makeVideo(path.join(dir, name), { frames: 90, offset }));
beforeAll(async () => void (dir = await mkdtemp(path.join(tmpdir(), "cap-sheet-"))));
afterAll(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

/** 時刻の文字は左上にあるので、下のほうを読む */
const indexes = (png: Awaited<ReturnType<typeof makeSheets>>[number], columns: number) => {
  const width = 320;
  const height = 180;
  return Array.from({ length: (png.height / height) * columns }, (_, i) =>
    readFrameIndex(png, {
      x: (i % columns) * width,
      y: Math.floor(i / columns) * height + height / 4,
      width,
      height: height / 2,
    }),
  );
};

it("指定した時刻のコマを、行ごとに並べる", async () => {
  const [png, ...rest] = await makeSheets(
    await source("動画 1.mp4"),
    [
      [0, 0.5],
      [1, 2],
    ],
    { width: 320 },
  );
  expect(rest).toEqual([]);
  expect([png?.width, png?.height]).toEqual([640, 360]);
  expect(indexes(png!, 2)).toEqual([0, 15, 30, 60]);
});
it("先頭が0秒でない動画でも、編集データと同じ時刻のコマが出る", async () => {
  const [png] = await makeSheets(await source("offset.mp4", 0.5), [[1, 2]], { width: 320 });
  expect(indexes(png!, 2)).toEqual([15, 45]);
});
it("左上に時刻を書く", async () => {
  const video = await source("label.mp4");
  const [png] = await makeSheets(video, [[1.5]], { width: 320 });
  const yellow = Array.from({ length: 60 * 20 }, (_, i) => pixel(png!, i % 60, Math.floor(i / 60)));
  expect(yellow.filter(([r, g, b]) => r > 200 && g > 200 && b < 80).length).toBeGreaterThan(30);
});
it("動画の範囲にない時刻は、黒いままにする", async () => {
  const [png] = await makeSheets(await source("short.mp4"), [[1, 99]], { width: 320 });
  expect(pixel(png!, 480, 120)).toEqual([0, 0, 0]);
});
it("縦に長くなるときは、画像を分ける", async () => {
  const rows = Array.from({ length: 12 }, () => [0]);
  const sheets = await makeSheets(await source("long.mp4"), rows, { width: 320 });
  expect(sheets.map((s) => s.height / 180)).toEqual([9, 3]);
});
it("切り抜く範囲は、画面に対する割合で指定する", async () => {
  // 右半分だけにすると、縦じまの上位5本だけが残る
  const [png] = await makeSheets(await source("crop.mp4"), [[1]], {
    width: 160,
    crop: parseCrop("0.5,0,0.5,1"),
  });
  expect([png?.width, png?.height]).toEqual([160, 180]);
  const bits = [0, 1, 2, 3, 4].map((i) => (pixel(png!, 16 + i * 32, 90)[1] > 125 ? 1 : 0));
  expect(bits).toEqual([0, 0, 0, 0, 0]);
});
it("画面からはみ出す切り抜きは断る", () => {
  expect(parseCrop("0.1,0.2,0.3,0.4")).toEqual({ x: 0.1, y: 0.2, width: 0.3, height: 0.4 });
  // Windows の PowerShell は、引用符のないカンマ区切りを空白区切りに変えて渡す
  expect(parseCrop("0.1 0.2 0.3 0.4")).toEqual(parseCrop("0.1,0.2,0.3,0.4"));
  for (const text of ["0.8,0,0.5,1", "0,0,0,1", "a,0,1,1", "0,0,1"])
    expect(() => parseCrop(text)).toThrow("--crop");
});
