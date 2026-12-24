// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import type { ImgHTMLAttributes } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { newsSettings } from "../../core/newsDefaults";
import { PORTRAIT, type ShortsDisplay } from "../../core/shorts";
import { projectOf } from "../../core/testing";
import { panelVideoStyle, ShortsOverlay } from "./ShortsOverlay";

vi.mock("remotion", () => ({
  Img: (p: ImgHTMLAttributes<HTMLImageElement>) => <img alt="" {...p} />,
}));
afterEach(cleanup);
const project = {
  ...projectOf(),
  output: { ...PORTRAIT, fps: 30 as const },
  news: { ...newsSettings(), round: "秋季リーグ", heading: "二死満塁から、サヨナラ" },
};
const show = (patch: Partial<ShortsDisplay>) =>
  render(
    <ShortsOverlay
      project={project}
      display={{ now: null, first: "7", last: "5", caption: "", band: null, final: null, ...patch }}
      logoUrl={() => ""}
    />,
  ).container;

it("見出しを行に分け、得点と、走者と、説明を出す", () => {
  const c = show({
    now: { inning: 4, half: "bottom", outs: 2, bases: [true, true, false] },
    caption: "あと1人",
  });
  expect(c.querySelectorAll("[data-part=heading]")).toHaveLength(2);
  expect(c.textContent).toContain("秋季リーグ");
  expect(c.textContent).toContain("4回裏");
  expect(c.textContent).toContain("あと1人");
  expect(c.querySelectorAll("[data-on=true]")).toHaveLength(2);
});
it("得点の帯を出し、最後は勝ったチームを強調する", () => {
  const c = show({
    last: "8x",
    band: {
      inning: 4,
      half: "bottom",
      name: "打者三",
      label: "タイムリー",
      team: "last",
      first: "7",
      last: "8x",
      scored: "last",
    },
  });
  expect(c.querySelector("[data-part=band]")?.textContent).toContain("打者三タイムリー");
  cleanup();
  const end = show({ last: "8x", final: { first: "7", last: "8x", winner: "last" } });
  expect(end.querySelector("[data-part=final]")?.textContent).toContain("試合終了");
  expect(end.querySelector("[data-won=true]")?.textContent).toBe("8x");
});
it("映す位置は、映像の端からはみ出さない", () => {
  expect(panelVideoStyle({ width: 1920, height: 1080 }, 0.5)).toMatchObject({
    width: 1920,
    height: 1080,
    left: -420,
  });
  expect(panelVideoStyle({ width: 1920, height: 1080 }, 0).left).toBeCloseTo(0);
  expect(panelVideoStyle({ width: 1920, height: 1080 }, 1).left).toBe(-840);
  // 縦長の映像は、幅に合わせる
  expect(panelVideoStyle({ width: 1080, height: 1920 }, 0.9)).toMatchObject({
    width: 1080,
    left: 0,
  });
});
