// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Scene } from "../../../core/schema";
import { projectOf, scene } from "../../../core/testing";
import { fakeClient, withClient } from "../../testing";
import { ClipEditor } from ".";

let now = 0;
beforeEach(() => {
  now = 0;
  Object.defineProperty(HTMLMediaElement.prototype, "currentTime", {
    configurable: true,
    get: () => now,
    set: (v: number) => (now = v),
  });
  Object.defineProperty(HTMLMediaElement.prototype, "paused", {
    configurable: true,
    get: () => true,
  });
  HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
  HTMLMediaElement.prototype.pause = vi.fn();
});
afterEach(cleanup);

const show = (patch: Partial<Scene> = {}) => {
  const undo = vi.fn();
  const ref: { scene: Scene } = { scene: scene({ clips: [], pitches: [], ...patch }) };
  const Host = () => {
    const [current, setCurrent] = useState(ref.scene);
    const [selected, setSelected] = useState<number | null>(null);
    ref.scene = current;
    return (
      <>
        <input aria-label="文字" />
        <ClipEditor
          slug="x"
          project={projectOf([current])}
          scene={current}
          selectedPitch={selected}
          seek={null}
          onSelectPitch={setSelected}
          onUpdateScene={(fn) => setCurrent(fn)}
          onPosition={() => undefined}
          onUndo={undo}
          onRedo={vi.fn()}
        />
      </>
    );
  };
  render(<Host />);
  return { ref, undo };
};
const press = (key: string, init = {}) => fireEvent.keyDown(document.body, { key, ...init });

it("キーだけで範囲と投球を入力できる", () => {
  const { ref } = show();
  now = 8;
  press("i");
  now = 10;
  press("p");
  press("s");
  now = 13;
  press("o");
  expect(ref.scene.clips).toEqual([{ sourceId: "v1", in: 8, out: 13 }]);
  expect(ref.scene.pitches).toEqual([
    { sourceId: "v1", time: 10, resultTime: 11, call: "swing", type: null },
  ]);
});
it("O が開始より前なら範囲を作らず、理由を出す", () => {
  const { ref } = show();
  now = 8;
  press("i");
  now = 7;
  press("o");
  expect(ref.scene.clips).toEqual([]);
  expect(screen.getByRole("alert").textContent).toContain("終了は開始より後");
});
it("I を打っていないときの O は、理由を出す", () => {
  const { ref } = show();
  now = 7;
  press("o");
  expect(ref.scene.clips).toEqual([]);
  expect(screen.getByRole("alert").textContent).toContain("開始");
});
it("文字の入力中と、Ctrl などとの組み合わせでは効かない", () => {
  const { ref } = show();
  fireEvent.keyDown(screen.getByLabelText("文字"), { key: "p" });
  press("p", { ctrlKey: true });
  expect(ref.scene.pitches).toEqual([]);
});
it("Ctrl+Z で元に戻し、コマ送りは動画のコマ数に合わせる", () => {
  const { undo } = show();
  press("z", { ctrlKey: true });
  expect(undo).toHaveBeenCalledOnce();
  now = 1;
  press(".");
  expect(now).toBeCloseTo(1 + 1 / 30, 5);
  press("ArrowLeft");
  expect(now).toBeCloseTo(1 / 30, 5);
  press("ArrowLeft");
  expect(now).toBe(0);
});
it("プレビューの用意ができるまで進み具合を出し、できたら動画を読み直す", async () => {
  let state: "running" | "ready" = "running";
  const current = scene();
  const client = fakeClient(projectOf([current]), {
    sourceStatus: async () => ({ state, progress: 0.4, message: null }),
  });
  const { container } = render(
    withClient(
      client,
      <ClipEditor
        slug="x"
        project={projectOf([current])}
        scene={current}
        selectedPitch={null}
        seek={null}
        onSelectPitch={vi.fn()}
        onUpdateScene={vi.fn()}
        onPosition={vi.fn()}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
      />,
    ),
  );
  expect(await screen.findByText("プレビューを作成中 40%")).toBeTruthy();
  const before = container.querySelector("video");
  state = "ready";
  await vi.waitFor(() => expect(screen.queryByText(/作成中/)).toBeNull(), { timeout: 3000 });
  expect(container.querySelector("video")).not.toBe(before);
});
it("時刻のない投球を選んで P を押すと、その投球に時刻が入る", () => {
  const blank = { sourceId: null, time: null, resultTime: null, call: "foul" as const, type: 2 };
  const { ref } = show({ pitches: [blank, { ...blank, call: "inPlay" }] });
  now = 20;
  press("p");
  now = 10;
  press("p");
  expect(ref.scene.pitches.map((p) => [p.call, p.time])).toEqual([
    ["ball", 10],
    ["foul", 20],
    ["inPlay", null],
  ]);
});
