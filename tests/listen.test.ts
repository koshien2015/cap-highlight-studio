import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { listenApp } from "../src/server/listen";
import { ProjectStore } from "../src/server/projects";

let dir = "";
beforeAll(async () => void (dir = await mkdtemp(path.join(tmpdir(), "cap-listen-"))));
afterAll(() => rm(dir, { recursive: true, force: true }));

it("重い処理で数秒止まっても、使い回した接続が切れない", async () => {
  const { origin, close } = await listenApp({ store: new ProjectStore(dir) });
  const get = () => fetch(`${origin}/api/projects`).then((r) => r.json());
  await get();
  await new Promise((r) => setTimeout(r, 50));
  // 書き出しの準備は、サーバーと同じプロセスを数秒止めることがある
  const until = Date.now() + 7_000;
  while (Date.now() < until);
  await expect(get()).resolves.toEqual([]);
  close();
}, 20_000);
