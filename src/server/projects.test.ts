import { mkdtemp, open, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { projectOf } from "../core/testing";
import { ProjectStore } from "./projects";

let root = "";
let store: ProjectStore;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "cap-store-"));
  store = new ProjectStore(root);
});
afterEach(() => rm(root, { recursive: true, force: true }));

const file = (slug: string, name = "project.json") => path.join(store.dir(slug), name);

it("保存して読み直すと同じ", async () => {
  const { slug, revision } = await store.create("決勝");
  expect(slug).toMatch(/^\d{8}-\d{6}-[0-9a-z]{4}$/);
  const written = await store.write(slug, projectOf(), revision);
  const read = await store.read(slug);
  expect(read.project).toEqual(projectOf());
  expect(written).toEqual({ ok: true, revision: read.revision });
  expect(await store.list()).toMatchObject([{ slug, title: "テスト" }]);
});

it("直前の版が project.prev.json に残る", async () => {
  const { slug, revision } = await store.create("前の版");
  await store.write(slug, projectOf(), revision);
  expect(JSON.parse(await readFile(file(slug, "project.prev.json"), "utf8"))).toMatchObject({
    title: "前の版",
  });
});

it("他から変更された後の保存は conflict で、ファイルは変わらない", async () => {
  const { slug, revision, project } = await store.create("x");
  await writeFile(file(slug), JSON.stringify({ ...project, title: "外で変更" }));
  expect(await store.write(slug, projectOf(), revision)).toMatchObject({
    ok: false,
    reason: "conflict",
  });
  expect((await store.read(slug)).project.title).toBe("外で変更");
});

it("同じ版をもとにした同時の保存は、片方だけが通る", async () => {
  const { slug, revision } = await store.create("x");
  const results = await Promise.all([
    store.write(slug, projectOf(), revision),
    store.write(slug, { ...projectOf(), title: "別" }, revision),
  ]);
  expect(results.map((r) => r.ok).sort()).toEqual([false, true]);
});

it("検証に通らないデータでは、ファイルは変わらない", async () => {
  const { slug, revision } = await store.create("x");
  const before = await readFile(file(slug), "utf8");
  expect(await store.write(slug, { title: 1 }, revision)).toMatchObject({
    ok: false,
    reason: "invalid",
  });
  expect(await readFile(file(slug), "utf8")).toBe(before);
});

it("壊れたファイルは、場所の分かるエラーになる", async () => {
  const { slug } = await store.create("x");
  await writeFile(file(slug), "{ 壊れた");
  await expect(store.read(slug)).rejects.toMatchObject({ name: "InvalidProjectError" });
  expect(await store.list()).toMatchObject([{ slug, title: "（読み込めません）" }]);
});

it("フォルダの外を指す slug を拒む", async () => {
  for (const slug of ["../x", "a/b", "..", "A", ""])
    await expect(store.read(slug)).rejects.toMatchObject({ name: "ProjectNotFoundError" });
});

it("他が読んでいる間でも保存できる", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "cap-busy-"));
  const store = new ProjectStore(root);
  const { slug, project, revision } = await store.create("x");
  const reader = await open(path.join(store.dir(slug), "project.json"));
  setTimeout(() => void reader.close(), 150);
  expect(await store.write(slug, { ...project, title: "y" }, revision)).toMatchObject({ ok: true });
  expect((await store.read(slug)).project.title).toBe("y");
  await rm(root, { recursive: true, force: true });
});
