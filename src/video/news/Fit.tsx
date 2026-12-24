import type { CSSProperties } from "react";
import { fitScale } from "../fit";

type Props = {
  text: string;
  size: number;
  width: number;
  align?: "left" | "center";
  /** 2文字か3文字の名前は、間を空けて並べる */
  isSpread?: boolean;
  style?: CSSProperties;
};

/** 決めた幅の中に1行で入れる。長いときだけ横に縮める */
export const Fit = ({ text, size, width, align = "center", isSpread = false, style }: Props) => {
  const length = [...text].length;
  const gap = isSpread && length === 2 ? 0.45 : isSpread && length === 3 ? 0.08 : 0;
  const scale = Math.min(1, fitScale(text, size, width - gap * size * (length - 1)));
  return (
    <span
      style={{
        display: "flex",
        justifyContent: align === "center" ? "center" : "flex-start",
        width,
        flexShrink: 0,
        fontSize: size,
        lineHeight: 1.2,
        whiteSpace: "pre",
        ...style,
      }}
    >
      <span
        style={{
          letterSpacing: gap * size,
          marginRight: -gap * size,
          transform: `scaleX(${scale})`,
          transformOrigin: align,
        }}
      >
        {text}
      </span>
    </span>
  );
};
