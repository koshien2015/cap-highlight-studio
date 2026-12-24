import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeVideo } from "../../tests/makeFixtures";
import type { Source } from "../core/schema";
import { projectOf, scene } from "../core/testing";
import { createApp } from "./app";
import { browse, createProxy, probe, serveFile, verifyProxy } from "./media";
import { ProjectStore } from "./projects";

let dir = "";
const files: Record<string, string> = {};
const source = async (file: string): Promise<Source> => ({ id: "v1", ...(await probe(file)) });

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "cap-media-"));
  const make = async (key: string, name: string, options: Parameters<typeof makeVideo>[1]) => {
    files[key] = await makeVideo(path.join(dir, name), options);
  };
  await Promise.all([
    make("normal", "normal.mp4", { frames: 60 }),
    make("variable", "variable.mp4", { frames: 40, variable: true }),
    make("rotated", "rotated.mp4", { frames: 30, rotate: 90 }),
    make("japanese", "【決勝】 1回 裏.mp4", { frames: 30, audio: false }),
    make("offset", "offset.mp4", { frames: 60, offset: 0.5 }),
    make("offsetMkv", "offset.mkv", { frames: 60, offset: 0.5 }),
    make("fast", "fast.mp4", { frames: 60, fps: 60 }),
  ]);
}, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

describe("プレビュー用の動画", () => {
  it.each(["normal", "variable", "rotated", "japanese", "offset", "offsetMkv"])(
    "%s: 元の動画と時刻が一致する",
    async (key) => {
      const src = await source(files[key] ?? "");
      const out = path.join(dir, `proxy-${key}.mp4`);
      const progress: number[] = [];
      await createProxy(src, out, (r) => progress.push(r), new AbortController().signal);
      expect(await verifyProxy(src.path, out)).toMatchObject({ ok: true });
      expect((await probe(out)).height).toBe(540);
      expect(progress.at(-1)).toBe(1);
    },
  );
  it("途中で止めると、書きかけのファイルが残らない", async () => {
    const abort = new AbortController();
    const out = path.join(dir, "aborted.mp4");
    const running = createProxy(
      await source(files.normal ?? ""),
      out,
      () => undefined,
      abort.signal,
    );
    abort.abort();
    await expect(running).rejects.toThrow();
    expect((await readdir(dir)).filter((f) => f.startsWith("aborted"))).toEqual([]);
  });
});

it("回転を反映した幅と高さ、コマ数、長さを返す", async () => {
  expect(await probe(files.normal ?? "")).toMatchObject({ width: 320, height: 180, fps: 30 });
  expect((await probe(files.normal ?? "")).duration).toBeCloseTo(2, 1);
  expect((await probe(files.offset ?? "")).duration).toBeCloseTo(2.5, 1);
  expect((await probe(files.offsetMkv ?? "")).duration).toBeCloseTo(2.5, 1);
  expect(await probe(files.rotated ?? "")).toMatchObject({ width: 180, height: 320 });
});

it("一部だけを返せる", async () => {
  const file = path.join(dir, "bytes.mp4");
  await writeFile(file, Buffer.from(Array.from({ length: 200 }, (_, i) => i)));
  const part = await serveFile(file, "bytes=100-149");
  expect(part.status).toBe(206);
  expect(part.headers.get("content-range")).toBe("bytes 100-149/200");
  expect(new Uint8Array(await part.arrayBuffer())[0]).toBe(100);
  expect((await (await serveFile(file, "bytes=-10")).arrayBuffer()).byteLength).toBe(10);
  expect((await (await serveFile(file, "bytes=150-")).arrayBuffer()).byteLength).toBe(50);
  expect((await (await serveFile(file, null)).arrayBuffer()).byteLength).toBe(200);
  expect((await serveFile(file, "bytes=500-")).status).toBe(416);
});

it("フォルダと動画だけを一覧にする", async () => {
  const root = path.join(dir, "list");
  await mkdir(path.join(root, "sub"), { recursive: true });
  await Promise.all(
    ["a.MP4", "b.txt", ".hidden.mp4"].map((n) => writeFile(path.join(root, n), "")),
  );
  expect(await browse(root)).toEqual({ dir: root, parent: dir, dirs: ["sub"], videos: ["a.MP4"] });
  await expect(browse(path.join(root, "none"))).rejects.toMatchObject({ name: "RejectedError" });
});

describe("動画の追加", () => {
  const setup = async () => {
    const store = new ProjectStore(await mkdtemp(path.join(dir, "store-")));
    const { slug } = await store.create("x");
    const app = createApp({ store, port: 4310 });
    const call = async (method: string, url: string, body?: unknown, headers = {}) =>
      app.request(`http://127.0.0.1:4310${url}`, {
        method,
        headers: { host: "127.0.0.1:4310", "content-type": "application/json", ...headers },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    const waitReady = async (id: string) => {
      for (let i = 0; i < 200; i++) {
        const status = await (
          await call("GET", `/api/projects/${slug}/sources/${id}/status`)
        ).json();
        if (status.state !== "queued" && status.state !== "running") return status;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw new Error("終わらない");
    };
    return { store, slug, call, waitReady };
  };

  it("追加するとプレビュー用を作り、両方を配る。登録していない動画は404", async () => {
    const { slug, call, waitReady } = await setup();
    const added = await call("POST", `/api/projects/${slug}/sources`, {
      path: `"${files.japanese}"`,
    });
    expect(added.status).toBe(200);
    expect((await added.json()).project.sources).toMatchObject([
      { id: "v1", path: files.japanese },
    ]);
    expect(await waitReady("v1")).toMatchObject({ state: "ready" });
    for (const variant of ["proxy", "original"]) {
      const res = await call("GET", `/media/${slug}/${variant}/v1`, undefined, {
        range: "bytes=0-99",
        origin: "http://localhost:3000",
      });
      expect([res.status, res.headers.get("access-control-allow-origin")]).toEqual([
        206,
        "http://localhost:3000",
      ]);
    }
    expect((await call("GET", `/media/${slug}/original/v9`)).status).toBe(404);
  });
  it("最初の動画のコマ数に合わせて書き出しのコマ数を決める", async () => {
    const { slug, call } = await setup();
    const body = await (
      await call("POST", `/api/projects/${slug}/sources`, { path: files.fast })
    ).json();
    expect(body.project.output.fps).toBe(60);
  });
  it("動画でないファイル、ないファイル、同じ動画の追加を、理由つきで断る", async () => {
    const { slug, call } = await setup();
    const text = path.join(dir, "text.mp4");
    await writeFile(text, "動画ではない");
    for (const p of [text, path.join(dir, "none.mp4"), "relative.mp4"])
      expect((await call("POST", `/api/projects/${slug}/sources`, { path: p })).status).toBe(422);
    await call("POST", `/api/projects/${slug}/sources`, { path: files.normal });
    expect(
      (await call("POST", `/api/projects/${slug}/sources`, { path: files.normal })).status,
    ).toBe(422);
  });
  it("なくなった動画は missing になり、同じ長さの動画に指定し直せる", async () => {
    const { slug, call, waitReady } = await setup();
    const moved = await makeVideo(path.join(dir, "moved.mp4"), { frames: 60 });
    await call("POST", `/api/projects/${slug}/sources`, { path: moved });
    await waitReady("v1");
    await rm(moved);
    expect(await waitReady("v1")).toMatchObject({ state: "missing" });
    const url = `/api/projects/${slug}/sources/v1`;
    expect((await call("PATCH", url, { path: files.fast })).status).toBe(200);
    expect(await waitReady("v1")).toMatchObject({ state: "ready" });
    const long = await makeVideo(path.join(dir, "long.mp4"), { frames: 90, fps: 15 });
    expect((await call("PATCH", url, { path: long })).status).toBe(422);
  }, 30_000);
});

it("使っていない動画は外せて、書き出しのコマ数も決め直す。使っている動画は断る", async () => {
  const store = new ProjectStore(await mkdtemp(path.join(dir, "store-")));
  const { slug } = await store.create("x");
  const app = createApp({ store, port: 4310 });
  const call = (method: string, id: string, body?: unknown) =>
    app.request(`http://127.0.0.1:4310/api/projects/${slug}/sources${id}`, {
      method,
      headers: { host: "127.0.0.1:4310", "content-type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  await call("POST", "", { path: files.fast });
  await call("POST", "", { path: files.normal });
  const removed = await (await call("DELETE", "/v1")).json();
  expect(removed.project).toMatchObject({ output: { fps: 30 }, sources: [{ id: "v2" }] });
  expect((await call("DELETE", "/v1")).status).toBe(422);
  await store.update(slug, (p) => ({
    ...projectOf([scene({ clips: [{ sourceId: "v2", in: 0, out: 1 }], pitches: [] })]),
    sources: p.sources,
  }));
  expect((await call("DELETE", "/v2")).status).toBe(422);
}, 30_000);
