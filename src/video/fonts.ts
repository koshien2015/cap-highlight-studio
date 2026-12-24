import "@fontsource/bebas-neue/400.css";
import "@fontsource/biz-udgothic/700.css";
import "@fontsource/noto-sans-jp/400.css";
import "@fontsource/noto-sans-jp/700.css";
import { useEffect, useState } from "react";
import { useDelayRender } from "remotion";

const FONTS = [
  '400 40px "Bebas Neue"',
  '700 40px "BIZ UDGothic"',
  '400 40px "Noto Sans JP"',
  '700 40px "Noto Sans JP"',
];

/** 使う文字のフォントを読み終えるまで、書き出しを待たせる */
export const useFontsReady = (text: string): void => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [handle] = useState(() => delayRender("フォントの読み込み"));
  useEffect(() => {
    Promise.all(FONTS.map((font) => document.fonts.load(font, text)))
      .then(() => continueRender(handle))
      .catch(cancelRender);
  }, [text, handle, continueRender, cancelRender]);
};
