import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Project } from "../../core/schema";
import { projectOf } from "../../core/testing";
import { fakeClient } from "../testing";
import { EditorStore } from "./EditorStore";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const titled =
  (title: string) =>
  (p: Project): Project => ({ ...p, title });
const open = async () => {
  const client = fakeClient(projectOf());
  const store = new EditorStore(client, "x");
  await store.start();
  return { client, store };
};

it("続けて変更しても保存は1回で、最後の内容になる", async () => {
  const { client, store } = await open();
  store.update(titled("a"));
  store.update(titled("b"));
  expect(store.state.saveState).toBe("saving");
  await vi.advanceTimersByTimeAsync(600);
  expect(client.saves).toBe(1);
  expect(client.current.title).toBe("b");
  expect(store.state.saveState).toBe("saved");
});
it("保存中の変更も、続けて保存する", async () => {
  const { client, store } = await open();
  client.delay = 300;
  store.update(titled("a"));
  await vi.advanceTimersByTimeAsync(600);
  store.update(titled("b"));
  await vi.advanceTimersByTimeAsync(2000);
  expect(client.current.title).toBe("b");
  expect(store.state.saveState).toBe("saved");
});
it("外で変わったら読み直す", async () => {
  const { client, store } = await open();
  client.changeOutside(titled("外"));
  await vi.advanceTimersByTimeAsync(2100);
  expect(store.state.project?.title).toBe("外");
});
it("未保存の変更があるときに外で変わると、選ぶまで保存しない", async () => {
  const { client, store } = await open();
  store.update(titled("自分"));
  client.changeOutside(titled("外"));
  await vi.advanceTimersByTimeAsync(5000);
  expect(store.state.saveState).toBe("conflict");
  store.update(titled("自分2"));
  await vi.advanceTimersByTimeAsync(5000);
  expect(client.current.title).toBe("外");
  await store.resolveConflict("mine");
  expect([client.current.title, store.state.saveState]).toEqual(["自分2", "saved"]);
});
it("衝突で相手を選ぶと、外の内容になる", async () => {
  const { client, store } = await open();
  store.update(titled("自分"));
  client.changeOutside(titled("外"));
  await vi.advanceTimersByTimeAsync(3000);
  await store.resolveConflict("theirs");
  expect(store.state).toMatchObject({ saveState: "saved", project: { title: "外" } });
});
it("元に戻す、やり直す", async () => {
  const { store } = await open();
  store.update(titled("a"));
  store.update(titled("b"));
  store.undo();
  expect(store.state.project?.title).toBe("a");
  store.redo();
  expect(store.state.project?.title).toBe("b");
  store.undo();
  store.update(titled("c"));
  store.redo();
  expect(store.state.project?.title).toBe("c");
});
it("誤りのある入力は保存せず、場所を出す", async () => {
  const { client, store } = await open();
  store.update((p) => ({ ...p, teams: { ...p.teams, first: { ...p.teams.first, color: "赤" } } }));
  await vi.advanceTimersByTimeAsync(600);
  expect(client.saves).toBe(0);
  expect(store.state).toMatchObject({
    saveState: "invalid",
    errors: [{ path: "teams.first.color" }],
  });
});
it("サーバーが止まっている間は offline になり、戻ると保存する", async () => {
  const { client, store } = await open();
  client.isDown = true;
  store.update(titled("a"));
  await vi.advanceTimersByTimeAsync(600);
  expect(store.state.saveState).toBe("offline");
  client.isDown = false;
  await vi.advanceTimersByTimeAsync(4000);
  expect([client.current.title, store.state.saveState]).toEqual(["a", "saved"]);
});
it("サーバー側の処理の前に、未保存の変更を保存する", async () => {
  const { client, store } = await open();
  store.update(titled("a"));
  await store.runOnServer(async () => {
    expect(client.current.title).toBe("a");
    return client.changeOutside((p) => ({ ...p, title: `${p.title}+取り込み` }));
  });
  expect(store.state).toMatchObject({ saveState: "saved", project: { title: "a+取り込み" } });
});
it("サーバー側の処理の間に変更したら、消さずにどちらを残すか尋ねる", async () => {
  const { client, store } = await open();
  await store.runOnServer(async () => {
    store.update(titled("処理中の変更"));
    return client.changeOutside(titled("取り込み"));
  });
  expect(store.state).toMatchObject({ saveState: "conflict", project: { title: "処理中の変更" } });
  await vi.advanceTimersByTimeAsync(3000);
  expect(client.current.title).toBe("取り込み");
  await store.resolveConflict("mine");
  expect(client.current.title).toBe("処理中の変更");
});
it("読み直している間に変更したら、消さずにどちらを残すか尋ねる", async () => {
  const { client, store } = await open();
  client.changeOutside(titled("外"));
  client.delay = 300;
  await vi.advanceTimersByTimeAsync(2400);
  store.update(titled("自分"));
  await vi.advanceTimersByTimeAsync(3000);
  expect(store.state).toMatchObject({ saveState: "conflict", project: { title: "自分" } });
});
