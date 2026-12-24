// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { atBat, projectOf, scene } from "../../../core/testing";
import type { Project } from "../../../core/schema";
import { AtBatList } from ".";

afterEach(cleanup);
const show = (initial: Project) => {
  const ref = { current: initial };
  const Host = () => {
    const [project, setProject] = useState(initial);
    ref.current = project;
    return (
      <AtBatList
        project={project}
        selectedSceneId={null}
        onSelect={() => undefined}
        onUpdate={setProject}
      />
    );
  };
  render(<Host />);
  return ref;
};

it("回ごとに打順・打者・結果を出し、チェックで使う打席に入る", async () => {
  const ref = show(projectOf([], [atBat({ hasAdvance: true })]));
  expect(screen.getByRole("heading", { name: "1回表" })).toBeTruthy();
  expect(screen.getByText("途中進塁")).toBeTruthy();
  await userEvent.click(screen.getByRole("checkbox", { name: "3. 打者三 2BH を使う" }));
  expect(ref.current.scenes.map((s) => s.atBatId)).toEqual(["first-1-3"]);
});
it("入力済みの打席は、確認してから外す", async () => {
  const ref = show(projectOf([scene()]));
  const box = screen.getByRole("checkbox", { name: /打者三/ });
  await userEvent.click(box);
  expect(ref.current.scenes).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "やめる" }));
  expect(screen.queryByRole("button", { name: "消す" })).toBeNull();
  await userEvent.click(box);
  await userEvent.click(screen.getByRole("button", { name: "消す" }));
  expect(ref.current.scenes).toHaveLength(0);
});
it("入力のない打席は、確認なしで外す", async () => {
  const ref = show(projectOf([scene({ clips: [], pitches: [] })]));
  await userEvent.click(screen.getByRole("checkbox", { name: /打者三/ }));
  expect(ref.current.scenes).toHaveLength(0);
});
