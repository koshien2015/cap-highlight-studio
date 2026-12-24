// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { createProject } from "../../../core/schema";
import { projectOf } from "../../../core/testing";
import { fakeClient, withClient } from "../../testing";
import { SourcePicker } from ".";

afterEach(cleanup);
it("フォルダをたどって動画を選ぶ", async () => {
  const onAdd = vi.fn(async () => undefined);
  const client = fakeClient(createProject("x"), {
    browse: async (dir) =>
      dir === "C:\\動画"
        ? { dir: "C:\\動画", parent: "C:\\", dirs: [], videos: ["1回 表.mp4"] }
        : { dir: "C:\\", parent: "", dirs: ["動画"], videos: [] },
  });
  render(
    withClient(
      client,
      <SourcePicker
        slug="x"
        project={createProject("x")}
        onAdd={onAdd}
        onRelink={vi.fn()}
        onRemove={vi.fn()}
      />,
    ),
  );
  await userEvent.click(screen.getByRole("button", { name: "動画を追加" }));
  await userEvent.click(await screen.findByRole("button", { name: "動画" }));
  await userEvent.click(await screen.findByRole("button", { name: "1回 表.mp4" }));
  expect(onAdd).toHaveBeenCalledWith("C:\\動画\\1回 表.mp4");
});
it("見つからない動画は、指定し直しを促す", async () => {
  const client = fakeClient(projectOf(), {
    sourceStatus: async () => ({ state: "missing", progress: 0, message: "動画が見つかりません" }),
  });
  render(
    withClient(
      client,
      <SourcePicker
        slug="x"
        project={projectOf()}
        onAdd={vi.fn()}
        onRelink={vi.fn()}
        onRemove={vi.fn()}
      />,
    ),
  );
  expect((await screen.findAllByText("動画が見つかりません")).length).toBe(2);
  expect(screen.getAllByRole("button", { name: "場所を指定し直す" })).toHaveLength(2);
});
it("使っていない動画だけ外せる", async () => {
  const onRemove = vi.fn(async () => undefined);
  render(
    withClient(
      fakeClient(projectOf()),
      <SourcePicker
        slug="x"
        project={projectOf()}
        onAdd={vi.fn()}
        onRelink={vi.fn()}
        onRemove={onRemove}
      />,
    ),
  );
  const [used, unused] = screen.getAllByRole<HTMLButtonElement>("button", { name: "外す" });
  expect(used?.disabled).toBe(true);
  await userEvent.click(unused!);
  expect(onRemove).toHaveBeenCalledWith("v2");
});
