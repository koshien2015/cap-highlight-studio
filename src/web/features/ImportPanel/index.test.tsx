// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { createProject } from "../../../core/schema";
import { projectOf } from "../../../core/testing";
import { ApiError } from "../../api/client";
import { ImportPanel } from ".";

afterEach(cleanup);
const submit = async () => {
  await userEvent.type(
    screen.getByLabelText("scoresheet の試合ページの URL"),
    "https://example.com/game/x",
  );
  await userEvent.click(screen.getByRole("button", { name: "取り込む" }));
};
it("URL を渡して取り込む", async () => {
  const onImport = vi.fn(async () => undefined);
  render(<ImportPanel project={createProject("x")} onImport={onImport} />);
  await submit();
  expect(onImport).toHaveBeenCalledWith("https://example.com/game/x");
});
it("失敗すると理由が出る", async () => {
  render(
    <ImportPanel
      project={createProject("x")}
      onImport={async () => {
        throw new ApiError(422, "試合が見つかりません", null);
      }}
    />,
  );
  await submit();
  expect((await screen.findByRole("alert")).textContent).toContain("試合が見つかりません");
});
it("取り込み済みなら、同じ試合を取り込み直せる", async () => {
  const onImport = vi.fn(async () => undefined);
  render(<ImportPanel project={projectOf()} onImport={onImport} />);
  await userEvent.click(screen.getByRole("button", { name: "取り込み直す" }));
  expect(onImport).toHaveBeenCalledWith(projectOf().game?.gameId);
});
