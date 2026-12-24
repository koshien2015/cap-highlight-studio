import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { makeVideo } from "../../tests/makeFixtures";
import { addScene } from "../core/scenes";
import { fakeFetch, fixtures } from "../scoresheet/testing";
import { ProjectStore } from "../server/projects";
import { runClip } from "./clip";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
let dir = "";
let video = "";
let store: ProjectStore;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "cap-clip-"));
  video = await makeVideo(path.join(dir, "一回 表.mp4"), { frames: 240 });
  store = new ProjectStore(path.join(dir, "projects"));
});
afterAll(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

const url = `https://cap-scorebook.com/game/${fixtures.withoutPitches.game.game_id}`;
const clip = async (...args: string[]) => {
  const lines: string[] = [];
  const code = await runClip(args, {
    store,
    fetchFn: fakeFetch(fixtures.withoutPitches).fetchFn,
    print: (line) => lines.push(line),
  });
  return { code, out: lines.join("\n") };
};
const create = async () => {
  const { code, out } = await clip("new", url, video, "--title", "決勝");
  expect(code).toBe(0);
  return /^編集: (\S+)$/m.exec(out)?.[1] ?? "";
};
const isJpeg = async (file: string) =>
  (await readFile(file)).subarray(0, 2).toString("hex") === "ffd8";
const images = (out: string) => [...out.matchAll(/^画像: (.+)$/gm)].map((m) => m[1] ?? "");

it("試合と動画から編集を作る。プレビュー用の動画は作らない", async () => {
  const slug = await create();
  const { project } = await store.read(slug);
  expect(project).toMatchObject({ title: "決勝", sources: [{ id: "v1", path: video }] });
  expect(project.game?.atBats.length).toBeGreaterThan(0);
  await expect(stat(path.join(store.dir(slug), "proxy"))).rejects.toThrow();
});
it("取り込みや動画の追加に失敗したら、作りかけの編集を残さない", async () => {
  const before = (await store.list()).length;
  const { code, out } = await clip("new", url, path.join(dir, "ない.mp4"));
  expect([code, out]).toEqual([1, "error 動画が見つかりません: ない.mp4"]);
  expect(await store.list()).toHaveLength(before);
});
it("打席を、結果と前後の状態と途中の進塁の数つきで並べる", async () => {
  const slug = await create();
  const { out } = await clip("atbats", slug);
  const lines = out.split("\n");
  const { game } = (await store.read(slug)).project;
  expect(lines).toHaveLength(game!.atBats.length);
  expect(
    lines.every((l) =>
      /^(first|last)-\d+-\d+ \d+回[表裏] \d+番 .+ [0-3]死[1-][2-][3-] \d+-\d+ → /.test(l),
    ),
  ).toBe(true);
  expect(lines.find((l) => l.startsWith("first-1-4 "))).toMatch(/ 途中の進塁\d+$/);
});
it("一覧画像と連続写真を作る", async () => {
  const slug = await create();
  const sheet = await clip("sheet", slug, "v1", "--from", "0", "--to", "6", "--step", "1");
  const strip = await clip(
    "strip",
    slug,
    "v1",
    "2",
    "4.5",
    "--step",
    "0.2",
    "--crop",
    "0.5,0.3,0.3,0.3",
  );
  for (const { code, out } of [sheet, strip]) {
    expect(code).toBe(0);
    expect(images(out)).toHaveLength(1);
    expect(await isJpeg(images(out)[0]!)).toBe(true);
  }
});
it("書き出して、結果の前後を画像で確かめる", async () => {
  const slug = await create();
  await store.update(slug, (project) => {
    const next = addScene(project, "first-1-1");
    return {
      ...next,
      scenes: next.scenes.map((s) => ({
        ...s,
        clips: [{ sourceId: "v1", in: 1, out: 3 }],
        pitches: [
          { sourceId: "v1", time: 1.5, resultTime: 2, call: "inPlay" as const, type: null },
        ],
      })),
    };
  });
  expect((await clip("check", slug)).out).toBe("error 書き出した動画がありません");
  const exported = await clip("export", slug);
  expect(exported.code).toBe(0);
  const file = /^書き出しました: (.+)$/m.exec(exported.out)?.[1] ?? "";
  expect((await stat(file)).size).toBeGreaterThan(0);
  const checked = await clip("check", slug);
  expect(checked.out).toContain("1行目: first-1-1 0.0〜2.0秒");
  expect(await isJpeg(images(checked.out)[0]!)).toBe(true);
});
it("書き出せない問題があれば、中身を出して止まる", async () => {
  const slug = await create();
  expect(await clip("export", slug)).toEqual({ code: 1, out: "error 使う打席を選んでください" });
});
it("使い方の間違いは、理由を出して 1 で終わる", async () => {
  const slug = await create();
  for (const [args, message] of [
    [[], "使い方"],
    [["atbats", "x-1"], "編集が見つかりません"],
    [["sheet", slug, "v9", "--from", "0", "--to", "1"], "動画が見つかりません: v9"],
    [["sheet", slug, "v1", "--from", "5", "--to", "1"], "--to"],
    [["sheet", slug, "v1", "--from", "0", "--to", "6", "--step", "0.001"], "コマが多すぎます"],
    [["strip", slug, "v1", "abc"], "数字"],
    [["sheet", slug, "v1", "--foo"], "--foo"],
  ] as const) {
    const { code, out } = await clip(...args);
    expect(code).toBe(1);
    expect(out).toContain(message);
  }
});
it("シナリオの下書きを作り、できあがりの秒数つきの読み原稿を出す", async () => {
  const slug = await create();
  const first = await clip("scenario", slug);
  expect(first.code).toBe(0);
  const { project } = await store.read(slug);
  expect(project.news).toBeDefined();
  expect(first.out).toContain(`見出し: ${project.news?.heading}`);
  expect(first.out).toMatch(/\S+ カット前 原稿 約\d+秒/);

  const cut = { sourceId: "v1", in: 1, out: 3 };
  await store.update(slug, (p) => ({
    ...p,
    news: { ...p.news!, opening: cut, openingScript: "冒頭の原稿" },
    scenes: p.scenes.map((s, i) => (i === 0 ? { ...s, clips: [cut] } : s)),
  }));
  const { out } = await clip("scenario", slug);
  expect(out).toMatch(/冒頭 0\.0〜2\.0秒 原稿 約1秒\n {2}冒頭の原稿/);
  expect(out).toContain(`${project.scenes[0]?.id} 2.0〜4.0秒`);
});
