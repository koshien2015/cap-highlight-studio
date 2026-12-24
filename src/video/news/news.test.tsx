// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ImgHTMLAttributes } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { NewsDisplay } from "../../core/news";
import { newsSettings } from "../../core/newsDefaults";
import { atBat, projectOf } from "../../core/testing";
import type { Project } from "../../core/schema";
import { NewsOverlay } from "./NewsOverlay";

// Remotion の Img は、動画の中でしか使えない
vi.mock("remotion", () => ({
  Img: (p: ImgHTMLAttributes<HTMLImageElement>) => <img alt="" {...p} />,
}));
afterEach(cleanup);
const project: Project = {
  ...projectOf([], [atBat(), atBat({ id: "last-1-1", half: "bottom", pitcherId: 3 })]),
  news: {
    ...newsSettings(),
    round: "春季リーグ6週目",
    heading: "見出し",
    ranks: { first: "6位", last: "" },
  },
};
const none: NewsDisplay = {
  card: false,
  bars: false,
  tag: null,
  situation: null,
  band: null,
  final: null,
};
const show = (patch: Partial<NewsDisplay>, p = project) =>
  render(<NewsOverlay project={p} display={{ ...none, ...patch }} logoUrl={(s) => `/logo/${s}`} />)
    .container;

it("対戦カードに、回、順位、先発を出す。順位のないほうは出さない", () => {
  const c = show({ card: true });
  expect(c.textContent).toContain("春季リーグ6週目");
  expect(c.textContent).toContain("打者三先発投手一");
  expect(c.querySelectorAll("[data-part=rank]")).toHaveLength(1);
  // 代わりの頭文字は、名前と重なるので出さない
  expect(c.querySelectorAll("[data-part=mark]")).toHaveLength(0);
});
it("上の帯に、対戦名と見出しを出す。見出しがなければ対戦名だけにする", () => {
  show({ bars: true });
  expect(screen.getByText("見出し")).toBeTruthy();
  cleanup();
  const c = show({ bars: true }, { ...project, news: newsSettings() });
  expect(c.querySelector("[data-part=heading]")).toBeNull();
  expect(c.querySelector("[data-part=match]")).toBeTruthy();
});
it("得点の帯は、点の入った側だけを強調する", () => {
  const c = show({
    band: {
      inning: 2,
      half: "bottom",
      name: "打者三",
      label: "ホームラン",
      team: "last",
      first: "0",
      last: "1x",
      scored: "last",
    },
  });
  expect(c.textContent).toContain("2回裏");
  expect(c.querySelector("[data-scored=true]")?.textContent).toBe("1x");
  expect(c.querySelector("[data-scored=false]")?.textContent).toBe("0");
});
it("走者の表示は、いる塁と攻撃側に印を付ける", () => {
  const c = show({
    situation: {
      pitcherName: "",
      batterName: "",
      orderLabel: "",
      pitchType: "",
      scoreFirst: 5,
      scoreLast: 2,
      bases: [true, false, true],
      half: "bottom",
      inning: 4,
      outs: 2,
      status: "",
      statusKind: "none",
      overridden: [],
    },
  });
  expect(c.textContent).toContain("4回ウラ");
  expect(c.textContent).toContain("2アウト");
  expect([...c.querySelectorAll("[data-on=true]")].map((e) => e.getAttribute("data-base"))).toEqual(
    ["first", "third"],
  );
  expect(c.querySelector("[data-offence=true]")?.textContent).toContain("後攻");
});
it("札は左右どちらにも出せる。最終スコアは勝ったほうを強調する", () => {
  const c = show({
    tag: { side: "left", name: "投手一", label: "先発/エース", team: "last" },
    final: { first: "1", last: "0", winner: "first" },
  });
  expect(c.querySelector("[data-part=tag]")?.getAttribute("data-side")).toBe("left");
  expect(screen.getByText("先発/エース")).toBeTruthy();
  expect(c.querySelector("[data-won=true]")?.textContent).toBe("1");
});
it("ロゴがないか読み込めなければ、チームの色と頭文字で代える", () => {
  const withLogo: Project = {
    ...project,
    teams: { ...project.teams, first: { ...project.teams.first, logo: "C:/a.png" } },
  };
  const c = show({ final: { first: "1", last: "0", winner: null } }, withLogo);
  expect([...c.querySelectorAll("img")].map((i) => i.getAttribute("src"))).toEqual(["/logo/first"]);
  expect(c.querySelectorAll("[data-part=mark]")).toHaveLength(1);
  fireEvent.error(c.querySelector("img")!);
  expect(c.querySelectorAll("[data-part=mark]")).toHaveLength(2);
});
