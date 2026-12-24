// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { findIssues } from "../../../core/checks";
import type { Project } from "../../../core/schema";
import { atBat, projectOf, scene } from "../../../core/testing";
import { DisplayEditor } from ".";

afterEach(cleanup);
const show = (initial: Project, time: number) => {
  const ref = { project: initial };
  const Host = () => {
    const [project, setProject] = useState(initial);
    ref.project = project;
    const current = project.scenes[0];
    if (!current) return null;
    return (
      <DisplayEditor
        project={project}
        scene={current}
        position={{ sourceId: "v1", time }}
        onUpdate={(fn) => setProject(fn)}
      />
    );
  };
  render(<Host />);
  return ref;
};
const type = async (label: string, value: string) => {
  const input = screen.getByRole("textbox", { name: label });
  await userEvent.clear(input);
  await userEvent.type(input, `${value}{Enter}`);
};

it("最初は試合全体を直す。結果の後の得点は corrections に入り、元に戻せる", async () => {
  const ref = show(projectOf(), 22);
  await type("先攻の得点", "4");
  expect(ref.project.corrections.atBats["first-1-3"]?.after?.score).toEqual({ first: 4 });
  const row = screen.getByRole("group", { name: "先攻の得点" });
  expect(within(row).getByText("修正済み")).toBeTruthy();
  await userEvent.click(within(row).getByRole("button", { name: "元に戻す" }));
  expect(ref.project.corrections.atBats).toEqual({});
});
it("このシーンだけを選ぶと overrides に入る", async () => {
  const ref = show(projectOf(), 9);
  await userEvent.click(screen.getByRole("radio", { name: "このシーンだけ" }));
  await type("打者の名前", "代打");
  expect(ref.project.scenes[0]?.overrides).toEqual([
    { from: { at: "start" }, field: "batterName", value: "代打" },
  ]);
  expect(ref.project.corrections.players).toEqual({});
});
it("途中進塁の走者を直すと、途中進塁の警告が消える", async () => {
  const ref = show(projectOf([scene()], [atBat({ hasAdvance: true })]), 12);
  expect(findIssues(ref.project).map((i) => i.code)).toContain("advance-unresolved");
  await userEvent.click(screen.getByRole("checkbox", { name: "三塁" }));
  expect(ref.project.scenes[0]?.overrides).toEqual([
    { from: { at: "result", n: 1 }, field: "bases", value: [false, true, true] },
  ]);
  expect(findIssues(ref.project).map((i) => i.code)).not.toContain("advance-unresolved");
});
it("数字でない得点は受け付けない", async () => {
  const ref = show(projectOf(), 22);
  await type("先攻の得点", "-2");
  expect(ref.project).toEqual(projectOf());
});
it("試合全体では、選手と結果を選び直せる", async () => {
  const ref = show(projectOf(), 22);
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "打者を選び直す" }), "11");
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "投手を選び直す" }), "3");
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "打席結果" }), "8");
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "アウトの数" }), "2");
  await userEvent.click(screen.getByRole("checkbox", { name: "一塁" }));
  await type("投手の名前", "改名");
  await type("球種の文字", "Gyro");
  await type("打順の文字", "PH");
  expect(ref.project.corrections).toEqual({
    players: { "3": "改名" },
    atBats: {
      "first-1-3": {
        batterId: 11,
        pitcherId: 3,
        resultCode: 8,
        after: { outs: 2, bases: [true, true, false] },
      },
    },
  });
  expect(ref.project.scenes[0]?.overrides.map((o) => [o.field, o.value])).toEqual([
    ["pitchType", "Gyro"],
    ["orderLabel", "PH"],
  ]);
});
