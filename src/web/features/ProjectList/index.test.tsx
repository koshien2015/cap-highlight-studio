// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { createProject } from "../../../core/schema";
import { fakeClient, withClient } from "../../testing";
import { ProjectList } from ".";

afterEach(cleanup);
it("編集の一覧を出し、新しく作ると開く", async () => {
  const onOpen = vi.fn();
  const client = fakeClient(createProject("x"), {
    listProjects: async () => [{ slug: "a", title: "決勝", updatedAt: "2026-12-24T00:00:00Z" }],
  });
  render(withClient(client, <ProjectList onOpen={onOpen} />));
  await userEvent.click(await screen.findByRole("button", { name: /決勝/ }));
  expect(onOpen).toHaveBeenLastCalledWith("a");
  await userEvent.type(screen.getByLabelText("新しい編集の名前"), "準決勝");
  await userEvent.click(screen.getByRole("button", { name: "作る" }));
  expect(onOpen).toHaveBeenLastCalledWith("new");
});
