// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Issue } from "../../../core/checks";
import { projectOf } from "../../../core/testing";
import { ApiError, type Client } from "../../api/client";
import { fakeClient, withClient } from "../../testing";
import { ExportPanel } from ".";

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);
const show = (overrides: Partial<Client> = {}) => {
  const onSelectScene = vi.fn();
  const project = projectOf();
  render(
    withClient(
      fakeClient(project, overrides),
      <ExportPanel
        slug="x"
        project={project}
        saveState="saved"
        sceneId="s1"
        onSelectScene={onSelectScene}
      />,
    ),
  );
  return { onSelectScene };
};
const whole = () => screen.findByRole<HTMLButtonElement>("button", { name: "全体を書き出す" });

it("error があると書き出しボタンが押せず、選ぶとそのシーンへ移る", async () => {
  const issue: Issue = {
    level: "error",
    sceneId: "s1",
    code: "no-clips",
    message: "使う範囲がありません",
  };
  const { onSelectScene } = show({ issues: async () => [issue] });
  await userEvent.click(await screen.findByRole("button", { name: /使う範囲がありません/ }));
  expect(onSelectScene).toHaveBeenCalledWith("s1");
  expect((await whole()).disabled).toBe(true);
});
it("警告だけなら書き出せて、進み具合が出て、中止できる", async () => {
  let isCancelled = false;
  show({
    issues: async () => [
      {
        level: "warning",
        sceneId: "s1",
        code: "clip-overlap",
        message: "同じ場面が2回使われています",
      },
    ],
    exportStatus: async () => ({
      state: isCancelled ? "cancelled" : "running",
      progress: 0.42,
      outPath: null,
      message: null,
    }),
    cancelExport: async () => void (isCancelled = true),
  });
  await vi.waitFor(async () => expect((await whole()).disabled).toBe(false));
  await userEvent.click(await whole());
  expect(await screen.findByText("42%")).toBeTruthy();
  expect((await whole()).disabled).toBe(true);
  await userEvent.click(screen.getByRole("button", { name: "中止" }));
  expect(await screen.findByText("中止しました", undefined, { timeout: 3000 })).toBeTruthy();
});
it("終わると保存先が出る。1シーンだけも選べる", async () => {
  const startExport = vi.fn(async () => ({ jobId: "j" }));
  show({
    startExport,
    exportStatus: async () => ({
      state: "done",
      progress: 1,
      outPath: "C:\\out\\a.mp4",
      message: null,
    }),
  });
  const button = await screen.findByRole<HTMLButtonElement>("button", {
    name: "選んだシーンだけ書き出す",
  });
  await vi.waitFor(() => expect(button.disabled).toBe(false));
  await userEvent.click(button);
  expect(startExport).toHaveBeenCalledWith("x", "s1");
  expect(await screen.findByText("C:\\out\\a.mp4")).toBeTruthy();
});
it("書き出しに失敗すると、理由が出る", async () => {
  show({
    exportStatus: async () => ({
      state: "failed",
      progress: 0.1,
      outPath: null,
      message: "書き出しに失敗しました: 空き容量",
    }),
  });
  await vi.waitFor(async () => expect((await whole()).disabled).toBe(false));
  await userEvent.click(await whole());
  expect((await screen.findByRole("alert")).textContent).toContain("空き容量");
});
it("サーバーを起動し直して書き出しが消えていたら、また始められる", async () => {
  sessionStorage.setItem("export:x", "old");
  show({
    exportStatus: async () => {
      throw new ApiError(404, "書き出しが見つかりません", null);
    },
  });
  await vi.waitFor(() => expect(sessionStorage.getItem("export:x")).toBeNull());
  await vi.waitFor(async () => expect((await whole()).disabled).toBe(false));
});
