import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { projectOf, scene, withClip } from "../src/core/testing";

// 1回ごとに Node.js を起動するので、混んでいると数秒かかる
vi.setConfig({ testTimeout: 30_000 });

let dir = "";
beforeAll(async () => void (dir = await mkdtemp(path.join(tmpdir(), "cap-validate-"))));
afterAll(() => rm(dir, { recursive: true, force: true }));

const validate = async (content: string) => {
  const file = path.join(dir, "project.json");
  await writeFile(file, content);
  return new Promise<{ code: number; out: string }>((resolve) => {
    const args = [path.resolve("scripts/run.mjs"), "scripts/validate.ts", file];
    execFile(process.execPath, args, (error, stdout) =>
      resolve({ code: error ? Number(error.code) : 0, out: stdout }),
    );
  });
};

it("問題がなければ 0 で終わる", async () => {
  expect(await validate(JSON.stringify(projectOf()))).toEqual({
    code: 0,
    out: "問題はありません\n",
  });
});
it("形の誤りと書き出せない問題は、1行に1件で出して 1 で終わる", async () => {
  const wrong = await validate(JSON.stringify(withClip({ out: 1 })));
  expect(wrong).toEqual({
    code: 1,
    out: "error scenes.0.clips.0.out: 終了は開始より後にしてください\n",
  });
  const empty = await validate(JSON.stringify(projectOf([scene({ clips: [] })])));
  expect(empty).toEqual({ code: 1, out: "error s1: 使う範囲がありません\n" });
  expect((await validate("{")).code).toBe(1);
});
it("警告だけなら 0 で終わる", async () => {
  const { code, out } = await validate(JSON.stringify(projectOf([scene({ pitches: [] })])));
  expect(code).toBe(0);
  expect(out).toMatch(/^warning s1: /);
});
