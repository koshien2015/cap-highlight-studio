/** 書き出し時間を測る。使い方: yarn bench <動画> [秒数] [fps] */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { serveVideo } from "../tests/serve";

const [file, secondsArg = "10", fpsArg = "30"] = process.argv.slice(2);
if (!file) throw new Error("動画のパスを指定してください");
const seconds = Number(secondsArg);
const fps = Number(fpsArg);
const server = await serveVideo(path.resolve(file));
const src = `${server.origin}/video`;
const dir = await mkdtemp(path.join(tmpdir(), "cap-bench-"));
try {
  const serveUrl = await bundle({ entryPoint: path.resolve("scripts/bench/Bench.tsx") });
  const inputProps = { src, fps, durationInFrames: Math.round(seconds * fps) };
  const composition = await selectComposition({ serveUrl, id: "Bench", inputProps });
  const startedAt = performance.now();
  await renderMedia({
    serveUrl,
    composition,
    inputProps,
    codec: "h264",
    outputLocation: path.join(dir, "out.mp4"),
    onBrowserLog: (log) => {
      if (log.type !== "log") console.log(log.type, log.text);
    },
  });
  const elapsed = (performance.now() - startedAt) / 1000;
  console.log(
    `${seconds}秒ぶん(${fps}fps): ${elapsed.toFixed(1)}秒、${(elapsed / seconds).toFixed(2)}倍`,
  );
} finally {
  server.close();
  await rm(dir, { recursive: true, force: true });
}
