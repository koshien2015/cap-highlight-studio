// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { projectOf } from "../core/testing";
import { App } from "./App";
import { fakeClient, withClient } from "./testing";

afterEach(() => {
  cleanup();
  window.location.hash = "";
});
it("一覧で選んだ編集を開き、一覧へ戻れる", async () => {
  const client = fakeClient(projectOf([]), {
    listProjects: async () => [{ slug: "a", title: "決勝", updatedAt: "2026-12-24T00:00:00Z" }],
  });
  render(withClient(client, <App />));
  await userEvent.click(await screen.findByRole("button", { name: /決勝/ }));
  await userEvent.click(await screen.findByRole("button", { name: "一覧へ" }));
  await waitFor(() => expect(screen.getByLabelText("新しい編集の名前")).toBeTruthy());
});
