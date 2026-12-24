import { useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onBlur"> & {
  value: string;
  /** 入力を終えたときに1回だけ呼ぶ。false を返すと、元の値に戻す */
  onCommit: (value: string) => boolean | void;
};

/** 1文字ごとではなく、Enter か、欄を離れたときに確定する */
export const CommitInput = ({ value, onCommit, ...rest }: Props) => {
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setDraft(value);
  }
  return (
    <input
      {...rest}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== value && onCommit(draft) === false) setDraft(value);
      }}
      onKeyDown={(e) => {
        // 日本語の変換を確定する Enter では終えない
        if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
      }}
    />
  );
};
