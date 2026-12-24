import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { fakeFetch, fixtures } from "../../scoresheet/testing";
import { createApp } from "../../server/app";
import { ProjectStore } from "../../server/projects";
import { ApiError, httpClient as client, messageOf } from "./client";

// 画面が呼ぶ URL と、本物のサーバーのルートが合っていることを確かめる
let dir = "";
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "cap-client-"));
  const store = new ProjectStore(path.join(dir, "projects"));
  const app = createApp({ store, port: 4310, fetchFn: fakeFetch(fixtures.withoutPitches).fetchFn });
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    const headers = { ...(init?.headers as Record<string, string>), host: "127.0.0.1:4310" };
    return app.request(`http://127.0.0.1:4310${url}`, { ...init, headers });
  });
});
afterEach(() => void vi.restoreAllMocks());
afterAll(async () => {
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});
const status = (promise: Promise<unknown>) =>
  promise.then(
    () => 200,
    (e: unknown) => (e instanceof ApiError ? e.status : e),
  );

it("作る、一覧、取り込む、保存、衝突", async () => {
  const { slug, project } = await client.createProject("決勝");
  expect((await client.listProjects()).map((p) => p.title)).toEqual(["決勝"]);
  expect((await client.readProject(slug)).project).toEqual(project);
  const url = `https://jcbl-score.com/game/${fixtures.withoutPitches.game.game_id}`;
  const imported = await client.importGame(slug, url);
  expect(imported.project.game?.atBats.length).toBeGreaterThan(0);
  const saved = await client.saveProject(
    slug,
    { ...imported.project, title: "準決勝" },
    imported.revision,
  );
  expect(await client.readRevision(slug)).toBe(saved);
  expect(await status(client.saveProject(slug, imported.project, imported.revision))).toBe(409);
  expect((await client.issues(slug)).map((i) => i.code)).toEqual(["no-scenes"]);
  expect(await status(client.startExport(slug))).toBe(422);
});
it("動画の追加、指定し直し、状況は、ないものを断る", async () => {
  const { slug } = await client.createProject("x");
  const missing = path.join(dir, "ない.mp4");
  expect(await status(client.addSource(slug, missing))).toBe(422);
  expect(await status(client.relinkSource(slug, "v9", missing))).not.toBe(200);
  expect((await client.sourceStatus(slug, "v9")).state).toBe("missing");
  expect((await client.browse(dir)).dirs).toContain("projects");
  expect((await client.browse(null)).videos).toEqual([]);
});
it("ない書き出しは 404。止めても失敗しない", async () => {
  expect(await status(client.exportStatus("none"))).toBe(404);
  expect(await status(client.cancelExport("none"))).toBe(200);
});
it("通信の失敗は、起動の確認を促す", () => {
  expect(messageOf(new TypeError("fetch failed"))).toContain("起動しているか");
  expect(messageOf(new ApiError(422, "理由", null))).toBe("理由");
});
