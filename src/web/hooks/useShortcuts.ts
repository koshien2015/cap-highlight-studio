import { useEffect, useRef } from "react";

const TEXT_INPUTS =
  "input:not([type=range]):not([type=radio]):not([type=checkbox]):not([type=color]), textarea, [contenteditable=true]";

const matches = (element: Element, selector: string): boolean => {
  try {
    return element.matches(selector);
  } catch {
    // 新しい書き方（:open など）を知らないブラウザ
    return false;
  }
};

/** 選んでいる部品が、そのキーを自分で使うか */
const isUsedByControl = (target: EventTarget | null, key: string): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest(TEXT_INPUTS)) return true;
  if (matches(target, "select:open")) return true;
  if (matches(target, "input[type=radio]") && key.startsWith("Arrow")) return true;
  // Tab キーで選んだボタンなどは、Space で押せるようにする。マウスで押した後は再生に使う
  return (
    key === " " &&
    matches(target, ":focus-visible") &&
    matches(target, "button, select, input:not([type=range])")
  );
};

type Shortcuts = { keys: Record<string, () => void>; onUndo: () => void; onRedo: () => void };

/** 画面全体のキー操作。文字の入力中は効かない */
export const useShortcuts = (shortcuts: Shortcuts): void => {
  const latest = useRef(shortcuts);
  useEffect(() => {
    latest.current = shortcuts;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (isUsedByControl(event.target, key)) return;
      const { keys, onUndo, onRedo } = latest.current;
      let action: (() => void) | undefined;
      if (event.ctrlKey || event.metaKey) {
        if (key === "z") action = event.shiftKey ? onRedo : onUndo;
        else if (key === "y") action = onRedo;
      } else if (!event.altKey) {
        action = keys[key];
      }
      if (!action) return;
      event.preventDefault();
      action();
    };
    // 選び終えた欄に残っていると、次のキーで値が変わってしまう
    const onChange = ({ target }: Event) => {
      if (target instanceof HTMLSelectElement) target.blur();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("change", onChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("change", onChange);
    };
  }, []);
};
