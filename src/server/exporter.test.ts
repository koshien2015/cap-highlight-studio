import { mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { serve, type ServerType } from "@hono/node-server";
import { afterAll, beforeAll, expect, it } from "vitest";
import { makeVideo } from "../../tests/makeFixtures";
import type { Project, Scene } from "../core/schema";
import { pitch, projectOf, scene } from "../core/testing";
import { createApp } from "./app";
import { runFf } from "./ffmpeg";
import { probe } from "./media";
import { ProjectStore } from "./projects";

let dir = "";
let base = "";
let server: ServerType;
let store: ProjectStore;
let video = "";

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => resolve(port));
    });
  });

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "cap-export-"));
  video = await makeVideo(path.join(dir, "【決勝】 1回 裏.mp4"), { frames: 150 });
  store = new ProjectStore(path.join(dir, "projects"));
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = serve({ fetch: createApp({ store, port }).fetch, hostname: "127.0.0.1", port });
}, 60_000);
afterAll(async () => {
  server?.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

const short = (id: string, from: number): Scene =>
  scene({
    id,
    clips: [{ sourceId: "v1", in: from, out: from + 1 }],
    pitches: [pitch({ time: from + 0.2, resultTime: from + 0.5, call: "inPlay" })],
  });
const save = async (scenes: Scene[], file = video) => {
  const { slug, revision } = await store.create("x");
  const project: Project = {
    ...projectOf(scenes),
    sources: [{ id: "v1", ...(await probe(video)), path: file }],
  };
  expect(await store.write(slug, project, revision)).toMatchObject({ ok: true });
  return slug;
};
const api = async (method: string, url: string, body?: unknown) => {
  const r = await fetch(base + url, {
    method,
    headers: { "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, body: await r.json() };
};
const waitEnd = async (jobId: string) => {
  for (;;) {
    const { body } = await api("GET", `/api/exports/${jobId}`);
    if (body.state !== "running") return body;
    await new Promise((r) => setTimeout(r, 100));
  }
};
const outFiles = (slug: string) => readdir(path.join(store.dir(slug), "out")).catch(() => []);

it("全体を書き出す。書き出し中は次を始められない", async () => {
  const slug = await save([short("s1", 0), short("s2", 2)]);
  const started = await api("POST", `/api/projects/${slug}/exports`, {});
  expect(started.status).toBe(202);
  expect((await api("POST", `/api/projects/${slug}/exports`, {})).status).toBe(409);
  const done = await waitEnd(started.body.jobId);
  expect(done).toMatchObject({ state: "done", progress: 1, message: null });
  expect(path.basename(done.outPath)).toMatch(/^\d{8}-\d{6}\.mp4$/);
  const streams = await runFf("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "stream=codec_name,nb_frames",
    "-of",
    "csv=p=0",
    done.outPath,
  ]);
  expect(streams).toContain("h264,60");
  expect(streams).toContain("aac");
}, 60_000);

it("1シーンだけなら、他のシーンに問題があっても書き出せる", async () => {
  const slug = await save([short("s1", 0), scene({ id: "s2", clips: [] })]);
  const all = await api("POST", `/api/projects/${slug}/exports`, {});
  expect(all).toMatchObject({
    status: 422,
    body: { issues: [{ code: "no-clips", sceneId: "s2" }] },
  });
  const one = await api("POST", `/api/projects/${slug}/exports`, { sceneId: "s1" });
  const done = await waitEnd(one.body.jobId);
  expect(done.state).toBe("done");
  expect(path.basename(done.outPath)).toMatch(/-s1\.mp4$/);
}, 60_000);

it("止めると cancelled になり、ファイルが残らない", async () => {
  const slug = await save([short("s1", 0), short("s2", 2)]);
  const { body } = await api("POST", `/api/projects/${slug}/exports`, {});
  expect((await api("DELETE", `/api/exports/${body.jobId}`)).status).toBe(200);
  expect((await waitEnd(body.jobId)).state).toBe("cancelled");
  expect(await outFiles(slug)).toEqual([]);
}, 60_000);

it("なくなった動画と、存在しないシーンを知らせる", async () => {
  const slug = await save([short("s1", 0)], path.join(dir, "なくなった.mp4"));
  expect((await api("GET", `/api/projects/${slug}/issues`)).body).toMatchObject([
    { level: "error", code: "source-missing", sceneId: "s1" },
  ]);
  expect((await api("POST", `/api/projects/${slug}/exports`, {})).status).toBe(422);
  expect((await api("POST", `/api/projects/${slug}/exports`, { sceneId: "none" })).status).toBe(
    422,
  );
  expect((await api("GET", "/api/exports/none")).status).toBe(404);
});
