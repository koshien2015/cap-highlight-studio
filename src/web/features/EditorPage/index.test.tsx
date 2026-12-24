// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Project } from "../../../core/schema";
import { atBat, projectOf, scene } from "../../../core/testing";
import { ApiError } from "../../api/client";
import { fakeClient, withClient } from "../../testing";
import { EditorPage } from ".";

let now = 0;
beforeEach(() => {
  now = 0;
  Object.defineProperty(HTMLMediaElement.prototype, "currentTime", {
    configurable: true,
    get: () => now,
    set: (v: number) => (now = v),
  });
  HTMLMediaElement.prototype.pause = vi.fn();
});
afterEach(cleanup);

const open = async (project: Project) => {
  const client = fakeClient(project);
  render(withClient(client, <EditorPage slug="x" onClose={vi.fn()} />));
  await screen.findByRole("button", { name: "一覧へ" });
  return client;
};
const press = (key: string) => fireEvent.keyDown(document.body, { key });

it("打席を選び、キーで入力したものが保存される", async () => {
  const client = await open(projectOf([]));
  await userEvent.click(screen.getByRole("checkbox", { name: /打者三/ }));
  now = 8;
  press("i");
  now = 10;
  press("p");
  now = 13;
  press("o");
  await waitFor(
    () => expect(client.current.scenes[0]?.clips).toEqual([{ sourceId: "v1", in: 8, out: 13 }]),
    { timeout: 2000 },
  );
  expect(client.current.scenes[0]?.pitches).toHaveLength(1);
  expect(await screen.findByText("保存済み")).toBeTruthy();
});
it("シーンを選ぶとその範囲の頭へ移り、前のシーンの I は持ち越さない", async () => {
  await open(
    projectOf(
      [
        scene(),
        scene({
          id: "s2",
          atBatId: "last-1-1",
          clips: [{ sourceId: "v1", in: 40, out: 50 }],
          pitches: [],
        }),
      ],
      [atBat(), atBat({ id: "last-1-1", half: "bottom", order: 1 })],
    ),
  );
  await userEvent.click(screen.getByRole("button", { name: /^3\./ }));
  expect(now).toBe(8);
  press("i");
  await userEvent.click(screen.getByRole("button", { name: /^1\./ }));
  expect(now).toBe(40);
  now = 45;
  press("o");
  expect(screen.getByRole("alert").textContent).toContain("開始");
});
it("取り込み前は「動画と試合」から始まる", async () => {
  await open({ ...projectOf([]), game: null, sources: [] });
  expect(screen.getByLabelText("scoresheet の試合ページの URL")).toBeTruthy();
});
it("衝突したら、どちらを残すか選べる", async () => {
  const client = await open(projectOf());
  client.saveProject = async () => {
    throw new ApiError(409, "他で変更されています", null);
  };
  await userEvent.click(screen.getByRole("button", { name: /^3\./ }));
  press("p");
  await userEvent.click(
    await screen.findByRole("button", { name: "外の変更を読み込む" }, { timeout: 2000 }),
  );
  expect(await screen.findByText("保存済み")).toBeTruthy();
});
it("投球の時刻を押すとそこへ移り、範囲の端を今の場所に合わせられる", async () => {
  const client = await open(projectOf());
  await userEvent.click(screen.getByRole("button", { name: /^3\./ }));
  await userEvent.click(screen.getByRole("button", { name: "0:20.0 へ" }));
  expect(now).toBe(20);
  await userEvent.click(screen.getAllByRole("button", { name: "開始を今に" })[1]!);
  await waitFor(() => expect(client.current.scenes[0]?.clips[1]?.in).toBe(20), { timeout: 2000 });
});
it("書き出しの問題から、そのシーンの編集へ移る", async () => {
  const client = await open(projectOf());
  client.issues = async () => [
    { level: "error", sceneId: "s1", code: "no-clips", message: "使う範囲がありません" },
  ];
  await userEvent.click(screen.getByRole("tab", { name: "表示の設定" }));
  expect(screen.getByLabelText("先攻の略称")).toBeTruthy();
  await userEvent.click(screen.getByRole("tab", { name: "書き出し" }));
  await userEvent.click(await screen.findByRole("button", { name: /使う範囲がありません/ }));
  expect(now).toBe(8);
  expect(screen.getByRole("region", { name: "表示の修正" })).toBeTruthy();
});
it("開けない編集は、理由を出して一覧へ戻れる", async () => {
  const client = fakeClient(projectOf(), {
    readProject: async () => {
      throw new ApiError(422, "project.json を読み込めません", {
        errors: [{ path: "teams", message: "形が違います" }],
      });
    },
  });
  render(withClient(client, <EditorPage slug="x" onClose={vi.fn()} />));
  expect((await screen.findByRole("alert")).textContent).toContain("読み込めません");
  expect(screen.getByText("teams: 形が違います")).toBeTruthy();
});
it("できあがりから戻ると、範囲がなければ案内が出る", async () => {
  await open(projectOf([scene({ clips: [], pitches: [] })]));
  await userEvent.click(screen.getByRole("button", { name: "できあがり（全体）" }));
  expect(screen.getByText("使う範囲を決めると、ここで確かめられます")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: /^3\./ }));
  await userEvent.click(screen.getByRole("button", { name: "カット" }));
  expect(screen.getByRole("region", { name: "カット" })).toBeTruthy();
});
