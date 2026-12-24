import { createReadStream } from "node:fs";
import { access, mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { z } from "zod";
import type { Source } from "../core/schema";
import { RejectedError } from "./errors";
import { runFf } from "./ffmpeg";

const VIDEO = /\.(mp4|mov|mkv|webm)$/i;
const MIME: Record<string, string> = {
  ".mkv": "video/x-matroska",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};
export const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );
export const isImage = (file: string): boolean =>
  MIME[path.extname(file).toLowerCase()]?.startsWith("image/") ?? false;
const PROXY_HEIGHT = 540;
/** 元とプレビュー用で、同じコマの時刻がこれ以上違えば使わない */
const MAX_DIFF_SEC = 0.02;

/** Windows のドライブの一覧を表す場所 */
const DRIVES = "";

export type Listing = { dir: string; parent: string | null; dirs: string[]; videos: string[] };

export const browse = async (dir: string | null): Promise<Listing> => {
  const isWindows = process.platform === "win32";
  if (dir === DRIVES && isWindows) {
    const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => `${c}:\\`);
    const found = await Promise.all(
      letters.map((d) =>
        access(d).then(
          () => [d],
          () => [],
        ),
      ),
    );
    return { dir: DRIVES, parent: null, dirs: found.flat(), videos: [] };
  }
  const target = path.resolve(dir || homedir());
  const entries = await readdir(target, { withFileTypes: true }).catch(() => {
    throw new RejectedError("フォルダを開けません");
  });
  const visible = entries.filter((e) => !e.name.startsWith("."));
  const names = (items: typeof entries) =>
    items.map((e) => e.name).sort((a, b) => a.localeCompare(b, "ja", { numeric: true }));
  const up = path.dirname(target);
  return {
    dir: target,
    parent: up !== target ? up : isWindows ? DRIVES : null,
    dirs: names(visible.filter((e) => e.isDirectory())),
    videos: names(visible.filter((e) => !e.isDirectory() && VIDEO.test(e.name))),
  };
};

const probeSchema = z.object({
  streams: z
    .array(
      z.object({
        width: z.number(),
        height: z.number(),
        avg_frame_rate: z.string(),
        side_data_list: z.array(z.object({ rotation: z.number().optional() })).optional(),
      }),
    )
    .min(1),
  format: z.object({
    format_name: z.string(),
    start_time: z.coerce.number().optional(),
    duration: z.coerce.number().positive(),
  }),
});

export const probe = async (file: string): Promise<Omit<Source, "id">> => {
  const text = await runFf("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-of",
    "json",
    "-show_entries",
    "stream=width,height,avg_frame_rate:stream_side_data=rotation:format=format_name,start_time,duration",
    file,
  ]);
  const { streams, format } = probeSchema.parse(JSON.parse(text));
  const stream = streams[0]!;
  const [num = 0, den = 1] = stream.avg_frame_rate.split("/").map(Number);
  const rotation = stream.side_data_list?.find((s) => s.rotation !== undefined)?.rotation ?? 0;
  const isSideways = Math.abs(rotation) % 180 === 90;
  // mp4 と mov の長さは、先頭の時刻を含まない
  const offset = format.format_name.includes("mp4") ? Math.max(0, format.start_time ?? 0) : 0;
  return {
    path: file,
    fps: num > 0 && den > 0 ? num / den : 30,
    duration: format.duration + offset,
    width: isSideways ? stream.height : stream.width,
    height: isSideways ? stream.width : stream.height,
  };
};

export const createProxy = async (
  source: Source,
  outPath: string,
  onProgress: (ratio: number) => void,
  signal: AbortSignal,
): Promise<void> => {
  const partial = outPath.replace(/\.mp4$/, ".part.mp4");
  await mkdir(path.dirname(outPath), { recursive: true });
  try {
    await runFf(
      "ffmpeg",
      [
        "-y",
        "-hide_banner",
        // 先頭が0秒でない動画でも、時刻をずらさない
        "-copyts",
        "-i",
        source.path,
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-vf",
        `scale=-2:${PROXY_HEIGHT}`,
        // 元のコマの時刻をそのまま残す
        "-fps_mode",
        "passthrough",
        "-enc_time_base",
        "1/90000",
        "-video_track_timescale",
        "90000",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "26",
        "-g",
        "15",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-ac",
        "2",
        "-movflags",
        "+faststart",
        partial,
      ],
      {
        signal,
        onStderr: (text) => {
          const m = [...text.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1);
          if (!m) return;
          const seconds = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
          onProgress(Math.min(0.99, seconds / source.duration));
        },
      },
    );
    await rename(partial, outPath);
    onProgress(1);
  } catch (error) {
    await rm(partial, { force: true, maxRetries: 5, retryDelay: 100 });
    throw error;
  }
};

const frameTimes = async (file: string): Promise<number[]> => {
  const text = await runFf("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "packet=pts_time,flags",
    "-of",
    "csv=p=0",
    file,
  ]);
  return (
    text
      .split(/\r?\n/)
      .map((line) => line.split(","))
      // D は、表示されずに捨てられるコマ
      .filter(([time, flags]) => time && !flags?.includes("D"))
      .map(([time]) => Number(time))
      .filter(Number.isFinite)
      .sort((a, b) => a - b)
  );
};

export const verifyProxy = async (
  sourcePath: string,
  proxyPath: string,
): Promise<{ ok: boolean; maxDiffSec: number }> => {
  const [source, proxy] = await Promise.all([frameTimes(sourcePath), frameTimes(proxyPath)]);
  if (source.length === 0 || source.length !== proxy.length)
    return { ok: false, maxDiffSec: Infinity };
  const maxDiffSec = source.reduce(
    (max, t, i) => Math.max(max, Math.abs(t - (proxy[i] ?? Infinity))),
    0,
  );
  return { ok: maxDiffSec <= MAX_DIFF_SEC, maxDiffSec };
};

export const serveFile = async (file: string, range: string | null): Promise<Response> => {
  const { size } = await stat(file);
  const headers = {
    "Content-Type": MIME[path.extname(file).toLowerCase()] ?? "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-cache",
  };
  const body = (start: number, end: number) =>
    Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream<Uint8Array>;

  const match = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  if (!match || (!match[1] && !match[2]))
    return new Response(size > 0 ? body(0, size - 1) : null, {
      headers: { ...headers, "Content-Length": String(size) },
    });
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start >= size || start > end)
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  return new Response(body(start, end), {
    status: 206,
    headers: {
      ...headers,
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${size}`,
    },
  });
};
