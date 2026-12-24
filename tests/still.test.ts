import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { PNG } from "pngjs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { projectOf, scene, pitch } from "../src/core/testing";
import { COMPOSITION_ID, type HighlightProps } from "../src/video/props";
import { makeVideo, pixel, readFrameIndex } from "./makeFixtures";
import { createProxy, probe } from "../src/server/media";
import { serveVideo } from "./serve";

let dir = "";
let serveUrl = "";
let server: Awaited<ReturnType<typeof serveVideo>>;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "cap-still-"));
  const [url, video] = await Promise.all([
    bundle({ entryPoint: path.resolve("src/video/index.ts") }),
    makeVideo(path.join(dir, "video.mp4"), { frames: 300 }),
  ]);
  serveUrl = url;
  server = await serveVideo(video);
}, 60_000);
afterAll(async () => {
  server?.close();
  await rm(dir, { recursive: true, force: true });
});

const still = async (frame: number) => {
  // 範囲は 2〜4秒 と 6〜9秒。投球1は 2.5秒、投球2は 7秒
  const project = projectOf([
    scene({
      clips: [
        { sourceId: "v1", in: 2, out: 4 },
        { sourceId: "v1", in: 6, out: 9 },
      ],
      pitches: [
        pitch({ time: 2.5, resultTime: 3 }),
        pitch({ time: 7, resultTime: 8, call: "inPlay" }),
      ],
    }),
  ]);
  const inputProps: HighlightProps = { project, mediaBaseUrl: server.origin, variant: "original" };
  const composition = await selectComposition({ serveUrl, id: COMPOSITION_ID, inputProps });
  const output = path.join(dir, `${frame}.png`);
  await renderStill({ serveUrl, composition, inputProps, frame, output });
  return { png: PNG.sync.read(await readFile(output)), composition };
};
const box = (png: PNG) => {
  const out: number[] = [];
  for (let y = 660; y < 1040; y += 3)
    for (let x = 1480; x < 1880; x += 3) out.push(...pixel(png, x, y));
  return Buffer.from(out);
};

it("範囲どおりのコマと、その時刻のスコアを描く", async () => {
  const [start, count, result] = await Promise.all([still(0), still(45), still(149)]);
  expect(start.composition).toMatchObject({
    durationInFrames: 150,
    fps: 30,
    width: 1920,
    height: 1080,
  });
  // 1つ目の範囲の先頭 = 元の60コマ目、45コマ目 = 105、最後 = 2つ目の範囲の末尾 = 269
  expect([start, count, result].map((s) => readFrameIndex(s.png))).toEqual([60, 105, 269]);
  expect(box(start.png).equals(box(count.png))).toBe(false);
  expect(box(count.png).equals(box(result.png))).toBe(false);
  // 結果は黄色の札。カウントのときは出ない
  const hasYellow = (png: PNG) => {
    for (let y = 980; y < 1035; y++)
      for (let x = 1740; x < 1880; x++) {
        const [r, g, b] = pixel(png, x, y);
        if (r > 240 && g > 160 && g < 210 && b < 90) return true;
      }
    return false;
  };
  expect(hasYellow(result.png)).toBe(true);
  expect(hasYellow(count.png)).toBe(false);
}, 60_000);

it.each([
  ["回転情報付き", { frames: 60, rotate: 90 }],
  ["先頭が0秒でない", { frames: 60, offset: 0.5 }],
  ["コマ間隔が一定でない", { frames: 60, variable: true }],
])(
  "%s: プレビュー用と元の動画で同じ場面を描く",
  async (name, options) => {
    const file = await makeVideo(path.join(dir, `${name}.mp4`), options);
    const proxy = path.join(dir, `${name}-proxy.mp4`);
    await createProxy(
      { id: "v1", ...(await probe(file)) },
      proxy,
      () => undefined,
      new AbortController().signal,
    );
    const project = projectOf([
      scene({
        clips: [{ sourceId: "v1", in: 1, out: 1.9 }],
        pitches: [pitch({ time: 1.1, resultTime: 1.2 })],
      }),
    ]);
    const render = async (target: string, frame: number) => {
      const { origin, close } = await serveVideo(target);
      const inputProps: HighlightProps = { project, mediaBaseUrl: origin, variant: "original" };
      const composition = await selectComposition({ serveUrl, id: COMPOSITION_ID, inputProps });
      const output = path.join(dir, `${path.parse(target).name}-${frame}.png`);
      await renderStill({ serveUrl, composition, inputProps, frame, output });
      close();
      return PNG.sync.read(await readFile(output));
    };
    for (const frame of [4, 17]) {
      const [a, b] = await Promise.all([render(file, frame), render(proxy, frame)]);
      let different = 0;
      let bright = 0;
      for (let y = 10; y < 1070; y += 20)
        for (let x = 600; x < 1320; x += 20) {
          const [pa, pb] = [pixel(a, x, y)[1], pixel(b, x, y)[1]];
          if (pa > 125) bright++;
          if (pa > 125 !== pb > 125) different++;
        }
      expect(bright).toBeGreaterThan(50);
      // じまの境目のにじみだけを許す
      expect(different).toBeLessThan(40);
    }
  },
  60_000,
);
