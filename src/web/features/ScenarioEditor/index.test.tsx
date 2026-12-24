// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { newsSettings, sceneNews } from "../../../core/newsDefaults";
import type { Project } from "../../../core/schema";
import { projectOf, scene } from "../../../core/testing";
import { ScenarioEditor } from ".";

afterEach(cleanup);
const show = (initial: Project) => {
  const ref = { project: initial, onDraft: vi.fn(async () => undefined), onSelect: vi.fn() };
  const Host = () => {
    const [project, setProject] = useState(initial);
    ref.project = project;
    return (
      <ScenarioEditor
        project={project}
        position={{ sourceId: "v1", time: 12.345 }}
        onUpdate={(fn) => setProject(fn)}
        onDraft={ref.onDraft}
        onSelectScene={ref.onSelect}
      />
    );
  };
  render(<Host />);
  return ref;
};
const news = () => ({
  ...projectOf([scene({ news: sceneNews({ script: "あ".repeat(120) }) })]),
  news: newsSettings(),
});
const type = async (label: string, value: string) => {
  await userEvent.clear(screen.getByLabelText(label));
  await userEvent.type(screen.getByLabelText(label), value);
  await userEvent.tab();
};

it("試合を取り込むまでは作れない", () => {
  show({ ...projectOf([]), game: null });
  expect(screen.getByText(/先に.*試合/)).toBeTruthy();
});
it("下書きを作るボタンを押すと、サーバーに頼む", async () => {
  const ref = show(projectOf());
  await userEvent.click(screen.getByRole("button", { name: "シナリオの下書きを作る" }));
  expect(ref.onDraft).toHaveBeenCalledOnce();
});
it("見出し、順位、色を変えられる", async () => {
  const ref = show(news());
  await type("見出し", "新しい見出し");
  await type("先攻の順位", "6位");
  expect(ref.project.news).toMatchObject({
    heading: "新しい見出し",
    ranks: { first: "6位", last: "" },
  });
});
it("場面の原稿、札、走者の表示、帯の文字を変えられる", async () => {
  const ref = show(news());
  const item = within(screen.getByRole("listitem"));
  expect(item.getByText(/1回表.*打者三/)).toBeTruthy();
  expect(item.getByText(/映像 13.0秒/).textContent).toContain("原稿 約20秒");
  await type("実況の原稿", "短い原稿");
  await userEvent.selectOptions(item.getByLabelText("名前の札"), "pitcher");
  await type("肩書き", "先発/エース");
  await userEvent.click(item.getByLabelText("走者と得点を出す"));
  await type("得点の帯の文字", "満塁弾");
  expect(ref.project.scenes[0]?.news).toEqual({
    script: "短い原稿",
    tag: { who: "pitcher", label: "先発/エース" },
    situation: true,
    band: "満塁弾",
  });
  await type("得点の帯の文字", " ");
  await userEvent.selectOptions(item.getByLabelText("名前の札"), "none");
  expect(ref.project.scenes[0]?.news).toMatchObject({ tag: null, band: null });
  await userEvent.click(item.getByRole("button", { name: "カットする" }));
  expect(ref.onSelect).toHaveBeenCalledWith("s1");
});
it("冒頭の映像を、今の位置から決めて、外せる", async () => {
  const ref = show(news());
  await userEvent.click(screen.getByRole("button", { name: "冒頭の映像を今の位置から5秒にする" }));
  expect(ref.project.news?.opening).toEqual({ sourceId: "v1", in: 12.35, out: 17.35 });
  await type("冒頭の映像の終了（秒）", "15");
  expect(ref.project.news?.opening?.out).toBe(15);
  await type("冒頭の映像の終了（秒）", "3");
  expect(ref.project.news?.opening?.out).toBe(15);
  await userEvent.click(screen.getByRole("button", { name: "冒頭の映像を外す" }));
  expect(ref.project.news?.opening).toBeNull();
});
it("ニュースの形をやめると、ハイライトに戻る", async () => {
  const ref = show(news());
  await userEvent.click(screen.getByRole("button", { name: "ニュースの形をやめる" }));
  expect(ref.project.news).toBeUndefined();
  expect(ref.project.scenes).toHaveLength(1);
});
it("縦にすると、画面に出す説明と映す位置を変えられ、横に戻せる", async () => {
  const ref = show(news());
  expect(screen.queryByLabelText("画面に出す説明")).toBeNull();
  await userEvent.selectOptions(screen.getByLabelText("動画の形"), "portrait");
  expect(ref.project.output).toMatchObject({ width: 1080, height: 1920 });
  await type("画面に出す説明", "二死満塁");
  expect(ref.project.scenes[0]?.news?.caption).toBe("二死満塁");
  const item = within(screen.getByRole("listitem"));
  fireEvent.change(item.getByLabelText("映す位置（左右）"), { target: { value: "0.7" } });
  expect(ref.project.scenes[0]?.clips.map((c) => c.focus)).toEqual([0.7, 0.7]);
  await userEvent.selectOptions(screen.getByLabelText("動画の形"), "landscape");
  expect(ref.project.output).toMatchObject({ width: 1920, height: 1080 });
});
it("縦のままニュースの形をやめると、横に戻る", async () => {
  const ref = show(news());
  await userEvent.selectOptions(screen.getByLabelText("動画の形"), "portrait");
  await userEvent.click(screen.getByRole("button", { name: "ニュースの形をやめる" }));
  expect(ref.project.output.width).toBe(1920);
});
