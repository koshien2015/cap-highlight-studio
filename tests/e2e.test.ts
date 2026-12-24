import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { addClip, addPitch, updatePitch } from "../src/core/edit";
import { addScene } from "../src/core/scenes";
import type { Project } from "../src/core/schema";
import { fakeFetch, fixtures } from "../src/scoresheet/testing";
import { runFf } from "../src/server/ffmpeg";
import { ProjectStore } from "../src/server/projects";
import { makeVideo, pixel, readFrameIndex } from "./makeFixtures";
import { serveApp } from "./serveApp";

let dir = "";
let app: Awaited<ReturnType<typeof serveApp>>;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "cap-e2e-"));
  await makeVideo(path.join(dir, "【決勝】 1回 裏.mp4"), { frames: 240 });
  app = await serveApp(
    new ProjectStore(path.join(dir, "projects")),
    fakeFetch(fixtures.withoutPitches).fetchFn,
  );
}, 60_000);
afterAll(async () => {
  app.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

/** from 秒から2秒を使い、0.5秒後に投げて、1秒後に結果が出る */
const enter = (project: Project, atBatId: string, from: number): Project => {
  const { sources } = project;
  const next = addScene(project, atBatId);
  return {
    ...next,
    scenes: next.scenes.map((s) => {
      if (s.atBatId !== atBatId) return s;
      const cut = addClip(s, { sourceId: "v1", in: from, out: from + 2 }, sources);
      const thrown = addPitch(cut, { sourceId: "v1", time: from + 0.5 }, sources);
      return updatePitch(thrown, 0, { call: "inPlay", type: 2, resultTime: from + 1 }, sources);
    }),
  };
};
const frameAt = async (video: string, frame: number) => {
  const out = path.join(dir, `frame-${frame}.png`);
  // 指定した時刻以降で最初のコマが出るので、半コマ手前を指定する
  const time = String((frame - 0.5) / 30);
  await runFf("ffmpeg", ["-y", "-ss", time, "-i", video, "-frames:v", "1", out]);
  return PNG.sync.read(await readFile(out));
};
/** 打者の行の右端に出る、打席結果の札の黄色い点の数 */
const yellowDots = (png: PNG): number => {
  let count = 0;
  for (let y = 980; y < 1035; y++)
    for (let x = 1740; x < 1880; x++) {
      const [r, g, b] = pixel(png, x, y);
      if (r > 235 && g > 160 && g < 210 && b < 100) count++;
    }
  return count;
};

it("取り込みから書き出しまで通り、結果が出た瞬間に表示が変わる", async () => {
  const { api } = app;
  const { slug } = (await api("POST", "/api/projects", { title: "決勝" })).body;
  const url = `https://jcbl-score.com/game/${fixtures.withoutPitches.game.game_id}`;
  expect((await api("POST", `/api/projects/${slug}/import`, { url })).status).toBe(200);
  const added = await api("POST", `/api/projects/${slug}/sources`, {
    path: path.join(dir, "【決勝】 1回 裏.mp4"),
  });
  expect(added.status).toBe(200);

  const imported: Project = added.body.project;
  const atBats = imported.game?.atBats ?? [];
  const double = atBats.find((a) => a.resultCode === 6);
  const other = atBats.find((a) => a !== double);
  if (!double || !other) throw new Error("テストデータに二塁打がありません");
  const project = enter(enter(imported, double.id, 0), other.id, 4);
  const saved = await api("PUT", `/api/projects/${slug}`, {
    project,
    baseRevision: added.body.revision,
  });
  expect(saved.status).toBe(200);

  const started = await api("POST", `/api/projects/${slug}/exports`, {});
  expect(started.status).toBe(202);
  const done = await app.waitExport(started.body.jobId);
  expect(done).toMatchObject({ state: "done" });

  // 二塁打のシーンが何番目かは、試合の順で決まる
  const start = project.scenes[0]?.atBatId === double.id ? 0 : 60;
  const [before, after] = await Promise.all([
    frameAt(done.outPath, start + 29),
    frameAt(done.outPath, start + 30),
  ]);
  expect([readFrameIndex(before), readFrameIndex(after)]).toEqual([29, 30]);
  expect(yellowDots(before)).toBe(0);
  expect(yellowDots(after)).toBeGreaterThan(100);
}, 90_000);
