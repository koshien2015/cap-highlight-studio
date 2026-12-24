import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { newsSettings } from "../core/newsDefaults";
import { fakeFetch, fixtures } from "../scoresheet/testing";
import { createApp } from "./app";
import { ProjectStore } from "./projects";

const A = "https://example.com/game/11111111-1111-4111-8111-111111111111";
let root = "";
let store: ProjectStore;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "cap-news-"));
  store = new ProjectStore(root);
});
afterEach(() => rm(root, { recursive: true, force: true }));

const call = (method: string, url: string, body?: unknown) =>
  createApp({ store, port: 4310, fetchFn: fakeFetch(fixtures.withoutPitches).fetchFn }).request(
    `http://127.0.0.1:4310${url}`,
    {
      method,
      headers: { host: "127.0.0.1:4310", "content-type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
  );
const imported = async () => {
  const { slug } = await store.create("編集");
  await call("POST", `/api/projects/${slug}/import`, { url: A });
  return slug;
};

it("新しい試合には、同じ名前のチームの略称、色、ロゴを前の編集から引き継ぐ", async () => {
  const first = await imported();
  await store.update(first, (p) => ({
    ...p,
    teams: {
      ...p.teams,
      last: { ...p.teams.last, shortName: "略", color: "#123456", logo: "C:/x.png" },
    },
  }));
  const { teams } = (await store.read(await imported())).project;
  expect(teams.last).toMatchObject({ shortName: "略", color: "#123456", logo: "C:/x.png" });
  expect(teams.first.shortName).toBe(teams.first.name);
});
it("シナリオの下書きを作り、ニュースの色と回は前の編集から引き継ぐ", async () => {
  const first = await imported();
  const theme = { ...newsSettings().theme, base: "#101010" };
  await store.update(first, (p) => ({ ...p, news: { ...newsSettings(), round: "6週目", theme } }));
  const slug = await imported();
  const response = await call("POST", `/api/projects/${slug}/scenario`);
  const { project } = await response.json();
  expect(project.news).toMatchObject({ round: "6週目", theme });
  expect(project.scenes.length).toBeGreaterThan(0);
});
it("試合を取り込む前は、下書きを断る", async () => {
  const { slug } = await store.create("空");
  expect((await call("POST", `/api/projects/${slug}/scenario`)).status).toBe(422);
});
it("ロゴを画像として返す。ないものと、画像でないものは返さない", async () => {
  const slug = await imported();
  const logo = path.join(root, "ロゴ.png");
  await writeFile(logo, "png");
  await writeFile(path.join(root, "secret.txt"), "x");
  const set = (file: string) =>
    store.update(slug, (p) => ({
      ...p,
      teams: { ...p.teams, first: { ...p.teams.first, logo: file } },
    }));
  const get = (side: string) => call("GET", `/media/${slug}/logo/${side}`);
  await set(logo);
  const found = await get("first");
  expect([found.status, found.headers.get("content-type")]).toEqual([200, "image/png"]);
  expect((await get("last")).status).toBe(404);
  await set(path.join(root, "secret.txt"));
  expect((await get("first")).status).toBe(404);
});
it("使うロゴと、冒頭の映像がなければ、書き出す前に知らせる", async () => {
  const slug = await imported();
  await store.update(slug, (p) => ({
    ...p,
    sources: [{ id: "v1", path: "C:/none.mp4", fps: 30, duration: 9, width: 16, height: 9 }],
    teams: { ...p.teams, first: { ...p.teams.first, logo: "C:/none.png" } },
    news: { ...newsSettings(), opening: { sourceId: "v1", in: 0, out: 1 } },
  }));
  const issues = await (await call("GET", `/api/projects/${slug}/issues`)).json();
  expect(issues.map((i: { code: string }) => i.code)).toEqual(
    expect.arrayContaining(["source-missing", "logo-missing"]),
  );
});
