import type { CSSProperties } from "react";
import type { Side } from "../../core/news";
import { newsSettings } from "../../core/newsDefaults";
import type { Project, Source } from "../../core/schema";
import { headingLines, type ShortsDisplay } from "../../core/shorts";
import { NEWS_FONT, NEWS_NUMBER_FONT } from "../fontNames";
import { Fit } from "./Fit";
import { Logo } from "./Logo";

type Props = { project: Project; display: ShortsDisplay; logoUrl: (side: Side) => string };

const SIDES = ["first", "last"] as const;
const WIDTH = 1080;
/** 映像は正方形。その下は、アプリのボタンや題名で隠れるので、文字を置かない */
const PANEL_SIZE = 1080;
const PANEL_TOP = 510;
const BAND_WIDTH = 960;

const row: CSSProperties = { display: "flex", alignItems: "center" };
const center: CSSProperties = { ...row, justifyContent: "center" };

export const SHORTS_PANEL: CSSProperties = {
  position: "absolute",
  left: 0,
  top: PANEL_TOP,
  width: PANEL_SIZE,
  height: PANEL_SIZE,
  overflow: "hidden",
};

/** 映像で正方形を埋め、focus の位置を中央に寄せる。端より外は映さない */
export const panelVideoStyle = (
  { width, height }: Pick<Source, "width" | "height">,
  focus = 0.5,
) => {
  const scale = Math.max(PANEL_SIZE / width, PANEL_SIZE / height);
  const [w, h] = [width * scale, height * scale];
  const left = Math.max(PANEL_SIZE - w, Math.min(0, PANEL_SIZE / 2 - focus * w));
  return { position: "absolute", width: w, height: h, left, top: (PANEL_SIZE - h) / 2 } as const;
};

const BASES = [
  { x: 92, y: 50 },
  { x: 56, y: 20 },
  { x: 20, y: 50 },
];

const Situation = ({ now }: { now: NonNullable<ShortsDisplay["now"]> }) => (
  <div
    style={{
      ...center,
      position: "absolute",
      left: "50%",
      transform: "translateX(-50%)",
      whiteSpace: "nowrap",
      top: PANEL_TOP + 24,
      height: 96,
      gap: 22,
      padding: "0 26px",
      background: "rgba(0,0,0,0.72)",
      borderRadius: 18,
      color: "white",
      fontSize: 48,
      fontWeight: 700,
    }}
  >
    <span>{`${now.inning}回${now.half === "top" ? "表" : "裏"}`}</span>
    <svg width={112} height={76} viewBox="0 0 112 76">
      {BASES.map(({ x, y }, i) => (
        <path
          key={x}
          data-on={now.bases[i]}
          d={`M${x} ${y - 18}l18 18-18 18-18-18Z`}
          fill={now.bases[i] ? "#ff8a00" : "#6d6d6d"}
        />
      ))}
    </svg>
    <span>{`${now.outs}アウト`}</span>
  </div>
);

/** 縦（1080x1920）の動画に重ねる部品。上から、見出し、スコア、映像 */
export const ShortsOverlay = ({ project, display, logoUrl }: Props) => {
  const { teams, news = newsSettings() } = project;
  const { theme } = news;
  const { now, caption, band, final } = display;
  const lines = headingLines(news.heading);
  const headingSize = lines.length > 1 ? 92 : 108;
  const isScored = (side: Side) => band?.scored === side || final?.winner === side;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        fontFamily: NEWS_FONT,
        color: "white",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: WIDTH,
          height: PANEL_TOP,
          background: theme.base,
        }}
      >
        <div
          style={{
            ...center,
            flexDirection: "column",
            position: "absolute",
            left: 0,
            top: 70,
            width: WIDTH,
            height: 290,
          }}
        >
          {news.round && (
            <Fit text={news.round} size={40} width={960} style={{ color: theme.label }} />
          )}
          {lines.map((line) => (
            <div key={line} data-part="heading" style={{ fontWeight: 900 }}>
              <Fit text={line} size={headingSize} width={1000} />
            </div>
          ))}
        </div>
        <div
          style={{
            ...row,
            position: "absolute",
            left: 24,
            top: 370,
            width: WIDTH - 48,
            height: 124,
            background: "white",
            borderRadius: 18,
            overflow: "hidden",
            color: "#1c1c1c",
            fontWeight: 700,
          }}
        >
          {SIDES.map((side) => (
            <div
              key={side}
              style={{
                ...row,
                flex: 1,
                height: "100%",
                gap: 14,
                flexDirection: side === "first" ? "row" : "row-reverse",
              }}
            >
              <div style={{ width: 26, height: "100%", background: teams[side].color }} />
              {teams[side].logo && <Logo team={teams[side]} url={logoUrl(side)} size={96} />}
              <Fit text={teams[side].shortName} size={62} width={teams[side].logo ? 210 : 310} />
              <span
                data-won={final?.winner === side}
                style={{
                  flex: 1,
                  textAlign: "center",
                  fontFamily: NEWS_NUMBER_FONT,
                  fontSize: 100,
                  lineHeight: 1,
                  color: isScored(side) ? theme.accent : undefined,
                }}
              >
                {display[side]}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: PANEL_TOP + PANEL_SIZE,
          width: WIDTH,
          bottom: 0,
          background: theme.base,
        }}
      />
      {now && <Situation now={now} />}
      {(caption || band || final) && (
        <div
          data-part={final ? "final" : band ? "band" : "caption"}
          style={{
            ...center,
            position: "absolute",
            left: (WIDTH - BAND_WIDTH) / 2,
            // 選手に重ならないよう、上の壁のあたりに置く
            top: PANEL_TOP + 136,
            width: BAND_WIDTH,
            height: 150,
            gap: 24,
            background: band ? "white" : `${theme.base}e0`,
            border: band ? `8px solid ${theme.accent}` : undefined,
            borderRadius: 24,
            boxSizing: "border-box",
            fontWeight: 900,
          }}
        >
          {band ? (
            <>
              {band.name && (
                <Fit text={band.name} size={84} width={380} style={{ color: "#1c1c1c" }} />
              )}
              <Fit
                text={band.label}
                size={84}
                width={band.name ? 480 : 880}
                style={{ color: theme.accent }}
              />
            </>
          ) : (
            <Fit text={final ? "試合終了" : caption} size={72} width={900} />
          )}
        </div>
      )}
    </div>
  );
};
