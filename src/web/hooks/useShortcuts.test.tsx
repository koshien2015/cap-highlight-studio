// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useShortcuts } from "./useShortcuts";

afterEach(cleanup);
const show = () => {
  const press = vi.fn();
  const Host = () => {
    useShortcuts({
      keys: { s: press, " ": press, ArrowLeft: press },
      onUndo: vi.fn(),
      onRedo: vi.fn(),
    });
    return (
      <>
        <input aria-label="位置" type="range" />
        <input aria-label="範囲" type="radio" />
        <input aria-label="文字" />
        <textarea aria-label="長文" />
        <select aria-label="球種">
          <option>Cutter</option>
          <option>Straight</option>
        </select>
      </>
    );
  };
  render(<Host />);
  /** 選んでいる部品にキーを送る。戻り値が false なら、部品の元の動きは止まっている */
  const send = (label: string, key: string) => {
    const target = screen.getByLabelText(label);
    target.focus();
    return fireEvent.keyDown(target, { key });
  };
  return { press, send };
};

it("再生位置のつまみを動かした後も、キーが効く", () => {
  const { press, send } = show();
  send("位置", "s");
  send("位置", " ");
  send("位置", "ArrowLeft");
  expect(press).toHaveBeenCalledTimes(3);
});
it("球種を選んだ後のキーは、球種を変えずに判定になる", () => {
  const { press, send } = show();
  expect(send("球種", "s")).toBe(false);
  expect(press).toHaveBeenCalledOnce();
});
it("球種を選び終えると、選択欄から離れる", () => {
  show();
  const select = screen.getByLabelText("球種");
  select.focus();
  fireEvent.change(select, { target: { value: "Straight" } });
  expect(document.activeElement).not.toBe(select);
});
it("直す範囲を選ぶ矢印キーは、奪わない", () => {
  const { press, send } = show();
  expect(send("範囲", "ArrowLeft")).toBe(true);
  send("範囲", "s");
  expect(press).toHaveBeenCalledOnce();
});
it("文字の入力中は効かない", () => {
  const { press, send } = show();
  send("文字", "s");
  send("長文", "s");
  expect(press).not.toHaveBeenCalled();
});
