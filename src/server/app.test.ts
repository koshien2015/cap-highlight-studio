import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Project } from "../core/schema";
import { scene } from "../core/testing";
import { fakeFetch, fixtures, type Fixture } from "../scoresheet/testing";
import { createApp } from "./app";
import { ProjectStore } from "./projects";

const URL_A = "https://example.com/game/11111111-1111-4111-8111-111111111111";
const URL_B = "https://example.com/game/22222222-2222-4222-8222-222222222222";
let root = "";
let store: ProjectStore;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "cap-app-"));
  store = new ProjectStore(root);
});
afterEach(() => rm(root, { recursive: true, force: true }));

const call = async (
  method: string,
  url: string,
  body?: unknown,
  options: { headers?: Record<string, string>; fixture?: Fixture } = {},
) => {
  const app = createApp({
    store,
    port: 4310,
    fetchFn: fakeFetch(options.fixture ?? fixtures.withoutPitches).fetchFn,
  });
  const response = await app.request(`http://127.0.0.1:4310${url}`, {
    method,
    headers: { host: "127.0.0.1:4310", "content-type": "application/json", ...options.headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
};
const create = async () =>
  (await call("POST", "/api/projects", { title: "決勝" })).body as {
    slug: string;
    revision: string;
    project: Project;
  };

describe("編集データ", () => {
  it("作成、一覧、読み込み、保存", async () => {
    const { slug, revision, project } = await create();
    expect((await call("GET", "/api/projects")).body).toMatchObject([{ slug, title: "決勝" }]);
    const saved = await call("PUT", `/api/projects/${slug}`, {
      project: { ...project, title: "準決勝" },
      baseRevision: revision,
    });
    expect(saved.status).toBe(200);
    expect((await call("GET", `/api/projects/${slug}`)).body.project.title).toBe("準決勝");
    expect((await call("GET", `/api/projects/${slug}/revision`)).body).toEqual({
      revision: saved.body.revision,
    });
  });
  it("衝突は409、検証の失敗は422、ない編集は404、JSON でない本文は400", async () => {
    const { slug, revision, project } = await create();
    expect(
      (await call("PUT", `/api/projects/${slug}`, { project, baseRevision: "old" })).status,
    ).toBe(409);
    expect(
      (await call("PUT", `/api/projects/${slug}`, { project: {}, baseRevision: revision })).status,
    ).toBe(422);
    expect((await call("GET", "/api/projects/none")).status).toBe(404);
    expect((await call("GET", "/api/projects/..%2Fx")).status).toBe(404);
    expect((await call("POST", "/api/projects", { title: 1 })).status).toBe(400);
  });
});

describe("アクセス制限", () => {
  it("別サイトの Origin と、知らない Host を拒む", async () => {
    expect(
      (
        await call("GET", "/api/projects", undefined, {
          headers: { origin: "https://evil.example" },
        })
      ).status,
    ).toBe(403);
    expect(
      (await call("GET", "/api/projects", undefined, { headers: { host: "evil.example:4310" } }))
        .status,
    ).toBe(403);
    expect(
      (
        await call("GET", "/api/projects", undefined, {
          headers: { origin: "http://localhost:4310" },
        })
      ).status,
    ).toBe(200);
  });
});

describe("取り込み", () => {
  const useAtBat = async (slug: string, atBatId: string) => {
    const { revision, project } = await store.read(slug);
    const next: Project = {
      ...project,
      corrections: { players: { "1": "修正" }, atBats: {} },
      scenes: [scene({ atBatId, clips: [], pitches: [] })],
    };
    expect(await store.write(slug, next, revision)).toMatchObject({ ok: true });
  };

  it("初回はチーム名と大会名も入る", async () => {
    const { slug } = await create();
    const { status, body } = await call("POST", `/api/projects/${slug}/import`, { url: URL_A });
    expect(status).toBe(200);
    expect(body.project).toMatchObject({
      eventTitle: { main: "テスト大会" },
      teams: { first: { name: "先攻チーム", shortName: "先攻チーム" } },
    });
    expect(body.project.game.atBats).toHaveLength(43);
  });
  it("取り込み直しても、修正・シーン・チームの設定が残る", async () => {
    const { slug } = await create();
    await call("POST", `/api/projects/${slug}/import`, { url: URL_A });
    await useAtBat(slug, "first-1-1");
    const { revision, project } = await store.read(slug);
    const teams = { ...project.teams, first: { ...project.teams.first, shortName: "先" } };
    await store.write(slug, { ...project, teams }, revision);
    const { body } = await call("POST", `/api/projects/${slug}/import`, { url: URL_A });
    expect(body.project).toMatchObject({
      corrections: { players: { "1": "修正" } },
      scenes: [{ atBatId: "first-1-1" }],
      teams: { first: { shortName: "先" } },
    });
  });
  it("使っている打席が消える取り込みは422で、打席を知らせる", async () => {
    const { slug } = await create();
    await call("POST", `/api/projects/${slug}/import`, { url: URL_A });
    await useAtBat(slug, "first-1-1");
    const fixture = structuredClone(fixtures.withoutPitches);
    fixture.status.first_results.situations = fixture.status.first_results.situations.slice(1);
    const { status, body } = await call(
      "POST",
      `/api/projects/${slug}/import`,
      { url: URL_A },
      { fixture },
    );
    expect(status).toBe(422);
    expect(body.message).toContain("1回表 1番");
    expect((await store.read(slug)).project.game?.atBats).toHaveLength(43);
  });
  it("シーンがあるときに別の試合は取り込めない", async () => {
    const { slug } = await create();
    await call("POST", `/api/projects/${slug}/import`, { url: URL_A });
    await useAtBat(slug, "first-1-1");
    expect(
      (
        await call(
          "POST",
          `/api/projects/${slug}/import`,
          { url: URL_B },
          { fixture: fixtures.withPitches },
        )
      ).status,
    ).toBe(422);
  });
  it("試合ページでない URL は422", async () => {
    const { slug } = await create();
    expect(
      (await call("POST", `/api/projects/${slug}/import`, { url: "https://example.com" })).status,
    ).toBe(422);
  });
});
