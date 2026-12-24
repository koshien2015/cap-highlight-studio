import { useState, type CSSProperties } from "react";
import { Img } from "remotion";
import type { Team } from "../../core/schema";
import { NEWS_FONT } from "../fontNames";

export type LogoProps = { team: Team; url: string; size: number; style?: CSSProperties };

/** ロゴがなければ、チームの色の四角に頭文字を入れて代える */
export const Logo = ({ team, url, size, style }: LogoProps) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const box: CSSProperties = { width: size, height: size, flexShrink: 0, ...style };
  if (team.logo && failedUrl !== url)
    return (
      <Img src={url} onError={() => setFailedUrl(url)} style={{ ...box, objectFit: "contain" }} />
    );
  return (
    <div
      data-part="mark"
      style={{
        ...box,
        display: "grid",
        placeItems: "center",
        background: team.color,
        color: "white",
        fontFamily: NEWS_FONT,
        fontWeight: 700,
        fontSize: size * 0.55,
        lineHeight: 1,
      }}
    >
      {[...team.shortName][0]}
    </div>
  );
};
