// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { Scene } from "../../../core/schema";
import { projectOf, scene } from "../../../core/testing";
import { PitchList } from ".";

afterEach(cleanup);
const show = (initial = scene()) => {
  const ref = { scene: initial as Scene };
  const onSeek = vi.fn();
  const Host = () => {
    const [current, setCurrent] = useState(initial);
    ref.scene = current;
    return (
      <PitchList
        project={projectOf([current])}
        scene={current}
        position={{ sourceId: "v1", time: 21.5 }}
        selectedPitch={0}
        onSelectPitch={vi.fn()}
        onSeek={onSeek}
        onUpdateScene={(fn) => setCurrent(fn)}
      />
    );
  };
  render(<Host />);
  return { ref, onSeek };
};
const row = (n: number) => within(screen.getByRole("listitem", { name: `${n}球目` }));

it("結果と球種を選び、判定を今の時刻にする", async () => {
  const { ref } = show();
  await userEvent.click(row(1).getByRole("button", { name: "ファウル" }));
  await userEvent.selectOptions(row(1).getByLabelText("球種"), "Slider");
  await userEvent.click(row(2).getByRole("button", { name: "判定を今の時刻に" }));
  expect(ref.scene.pitches).toMatchObject([{ call: "foul", type: 2 }, { resultTime: 21.5 }]);
});
it("時刻を押すとそこへ移り、投球と範囲を消せる", async () => {
  const { ref, onSeek } = show();
  await userEvent.click(row(2).getByRole("button", { name: "0:20.0 へ" }));
  expect(onSeek).toHaveBeenCalledWith({ sourceId: "v1", time: 20 });
  await userEvent.click(row(1).getByRole("button", { name: "投球を消す" }));
  expect(ref.scene.pitches).toHaveLength(1);
  await userEvent.click(screen.getAllByRole("button", { name: "範囲を消す" })[0]!);
  expect(ref.scene.clips).toHaveLength(1);
});
it("開始カウントを選べる", async () => {
  const { ref } = show();
  await userEvent.selectOptions(screen.getByLabelText("ボール"), "3");
  await userEvent.selectOptions(screen.getByLabelText("ストライク"), "2");
  expect(ref.scene.startCount).toEqual({ ball: 3, strike: 2 });
});
it("投球の時刻を、今の時刻に直せる", async () => {
  const { ref } = show();
  await userEvent.click(row(2).getByRole("button", { name: "投球を今の時刻に" }));
  expect(ref.scene.pitches[1]).toMatchObject({ time: 21.5, resultTime: 22.5 });
});
