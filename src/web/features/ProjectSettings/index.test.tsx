// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import type { Project } from "../../../core/schema";
import { projectOf } from "../../../core/testing";
import { ProjectSettings } from ".";

afterEach(cleanup);
it("略称、色、大会名、球種の文字を変えられる", async () => {
  const ref: { project: Project } = { project: projectOf() };
  const Host = () => {
    const [project, setProject] = useState(ref.project);
    ref.project = project;
    return <ProjectSettings project={project} onUpdate={(fn) => setProject(fn)} />;
  };
  render(<Host />);
  const type = async (label: string, value: string) => {
    await userEvent.clear(screen.getByLabelText(label));
    await userEvent.type(screen.getByLabelText(label), `${value}{Enter}`);
  };
  await type("先攻の略称", "先攻略");
  await type("先攻のロゴ（画像の場所）", '"C:/ロゴ.png"');
  expect(ref.project.teams.first.logo).toBe("C:/ロゴ.png");
  await type("大会名（2行目）", "決勝");
  await type("Slider", "スライダー");
  const color = screen.getByLabelText("後攻の色");
  fireEvent.change(color, { target: { value: "#112233" } });
  fireEvent.blur(color);
  expect(ref.project.teams).toMatchObject({
    first: { shortName: "先攻略" },
    last: { color: "#112233" },
  });
  expect(ref.project.eventTitle.sub).toBe("決勝");
  expect(ref.project.pitchTypeLabels).toEqual({ "2": "スライダー" });
});
