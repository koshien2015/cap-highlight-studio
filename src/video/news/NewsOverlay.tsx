import type { CSSProperties, ReactNode } from "react";
import { correctedGame, type ScoreDisplay } from "../../core/display";
import {
  starters,
  type FinalResult,
  type NameTag,
  type NewsDisplay,
  type ScoreBand,
  type Side,
} from "../../core/news";
import { newsSettings } from "../../core/newsDefaults";
import type { News, Project } from "../../core/schema";
import { NEWS_FONT, NEWS_NUMBER_FONT } from "../fontNames";
import { Fit } from "./Fit";
import { Logo } from "./Logo";

type Props = { project: Project; display: NewsDisplay; logoUrl: (side: Side) => string };
type PartProps = {
  news: News;
  teams: Project["teams"];
  logo: (side: Side, size: number, style?: CSSProperties) => ReactNode;
};

/** 寸法は 2560x1440 の動画で測った値のまま書き、全体を縮める */
const SCALE = 1920 / 2560;
const INK = "#1c1c1c";
const SIDES = ["first", "last"] as const;

const at = (left: number, top: number, width: number, height: number): CSSProperties => ({
  position: "absolute",
  left,
  top,
  width,
  height,
  boxSizing: "border-box",
});
const row: CSSProperties = { display: "flex", alignItems: "center" };
const center: CSSProperties = { ...row, justifyContent: "center" };

const Cross = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 10 10" style={{ flexShrink: 0 }}>
    <path d="M0.5 0.5 9.5 9.5M9.5 0.5 0.5 9.5" stroke="white" strokeWidth={0.45} />
  </svg>
);

const MatchCard = ({ news, teams, logo, game }: PartProps & { game: Project["game"] }) => {
  const { base, line, label } = news.theme;
  const pitchers = game ? starters(game) : { first: "", last: "" };
  return (
    <div style={{ opacity: 0.96, color: "white" }}>
      {news.round && (
        <div style={{ ...at(260, 1046, 678, 116), ...center, background: base }}>
          <Fit text={news.round} size={66} width={640} style={{ letterSpacing: 4 }} />
        </div>
      )}
      {SIDES.map(
        (side) =>
          news.ranks[side] && (
            <div
              key={side}
              data-part="rank"
              style={{
                ...at(side === "first" ? 0 : 1040, 1106, side === "first" ? 180 : 203, 70),
                ...center,
                background: base,
                color: label,
                fontWeight: 700,
              }}
            >
              <Fit text={news.ranks[side]} size={52} width={170} />
            </div>
          ),
      )}
      <div style={{ ...at(0, 1174, 1243, 266), background: base }}>
        <div style={{ position: "absolute", left: 50, top: 22, opacity: 0.6 }}>
          {teams.first.logo && logo("first", 190)}
        </div>
        <div style={{ position: "absolute", left: 1015, top: 22, opacity: 0.6 }}>
          {teams.last.logo && logo("last", 190)}
        </div>
        <div style={{ ...at(100, 18, 1040, 160), ...row, justifyContent: "space-between" }}>
          <Fit text={teams.first.shortName} size={116} width={400} isSpread />
          <Cross size={96} />
          <Fit text={teams.last.shortName} size={116} width={400} isSpread />
        </div>
        <div style={{ ...at(0, 186, 1243, 12), background: line }} />
        <div style={{ ...at(100, 204, 1040, 56), ...row, justifyContent: "space-between" }}>
          <Fit text={pitchers.first} size={44} width={400} isSpread />
          <Fit text="先発" size={40} width={120} isSpread />
          <Fit text={pitchers.last} size={44} width={400} isSpread />
        </div>
      </div>
    </div>
  );
};

const Bars = ({ news, teams, logo }: PartProps) => (
  <div style={{ color: "white" }}>
    <div
      data-part="match"
      style={{
        ...at(18, 0, 644, 118),
        ...center,
        gap: 30,
        background: `${news.theme.base}a6`,
        borderLeft: `8px solid ${teams.first.color}`,
        borderRight: `8px solid ${teams.last.color}`,
      }}
    >
      <Fit text={teams.first.shortName} size={76} width={230} />
      <Cross size={80} />
      <Fit text={teams.last.shortName} size={76} width={230} />
    </div>
    {news.heading && (
      <div
        data-part="heading"
        style={{
          ...at(1530, 0, 1016, 118),
          ...center,
          gap: 24,
          paddingBottom: 14,
          background: news.theme.base,
        }}
      >
        {logo("first", 84)}
        <Fit text={news.heading} size={64} width={760} />
        {logo("last", 84)}
        <div style={{ ...at(12, 100, 992, 8), background: news.theme.line }} />
      </div>
    )}
  </div>
);

const OUTLINE = [-4, 0, 4]
  .flatMap((x) => [-4, 0, 4].map((y) => `${x}px ${y}px 3px #000`))
  .join(", ");

const Tag = ({ news, logo, tag }: PartProps & { tag: NameTag }) => (
  <div data-part="tag" data-side={tag.side}>
    <Fit
      text={tag.label}
      size={66}
      width={800}
      align="left"
      style={{
        position: "absolute",
        left: tag.side === "left" ? 120 : 1668,
        top: 1116,
        color: "white",
        textShadow: OUTLINE,
      }}
    />
    <div
      style={{
        ...at(tag.side === "left" ? 104 : 1652, 1204, 802, 236),
        ...row,
        padding: "0 22px",
        background: news.theme.base,
        color: "white",
      }}
    >
      {logo(tag.team, 190)}
      <Fit text={tag.name} size={140} width={560} isSpread />
    </div>
  </div>
);

/** 数字だけを大きくした「2回表」など */
const Counted = ({ n, unit, size }: { n: number; unit: string; size: number }) => (
  <span style={{ whiteSpace: "pre", lineHeight: 1 }}>
    <span style={{ fontFamily: NEWS_NUMBER_FONT, fontSize: size }}>{n}</span>
    <span style={{ fontSize: size * 0.5, marginLeft: size * 0.08 }}>{unit}</span>
  </span>
);

const Band = ({ news, teams, logo, band }: PartProps & { band: ScoreBand }) => {
  const score = (side: Side) => (
    <span
      data-scored={band.scored === side}
      style={{
        fontFamily: NEWS_NUMBER_FONT,
        fontSize: 120,
        color: band.scored === side ? news.theme.accent : INK,
      }}
    >
      {band[side]}
    </span>
  );
  return (
    <div
      style={{
        ...at(176, 1172, 2208, 200),
        ...row,
        gap: 22,
        padding: "0 22px",
        background: "white",
        border: `9px solid ${news.theme.base}`,
        borderRadius: 30,
        boxShadow: "10px 12px 12px rgba(0,0,0,0.65)",
        color: INK,
        fontWeight: 700,
      }}
    >
      <div
        style={{
          ...center,
          width: 226,
          height: 168,
          flexShrink: 0,
          background: "black",
          borderRadius: 20,
          color: news.theme.label,
        }}
      >
        <Counted n={band.inning} unit={band.half === "top" ? "回表" : "回裏"} size={104} />
      </div>
      {logo(band.team, 160)}
      <Fit text={band.name} size={126} width={430} isSpread />
      <Fit text={band.label} size={80} width={400} style={{ color: news.theme.accent }} />
      <div style={{ ...center, flex: 1, gap: 26, lineHeight: 1 }}>
        <Fit text={teams.first.shortName} size={90} width={210} isSpread />
        <span style={{ ...row, gap: 24, whiteSpace: "pre" }}>
          {score("first")}
          <span style={{ width: 36, height: 13, background: INK }} />
          {score("last")}
        </span>
        <Fit text={teams.last.shortName} size={90} width={210} isSpread />
      </div>
    </div>
  );
};

const BASES = [
  { name: "first", x: 755, y: 218 },
  { name: "second", x: 413, y: 34 },
  { name: "third", x: 71, y: 218 },
] as const;

const Situation = ({ news, teams, now }: PartProps & { now: ScoreDisplay }) => (
  <div style={{ ...at(1722, 1000, 830, 440), color: INK, fontWeight: 700 }}>
    <svg width={826} height={440} viewBox="0 0 826 440" style={{ position: "absolute" }}>
      <path d="M413 2 822 218 413 434 4 218Z" fill="white" stroke="black" strokeWidth={5} />
      {BASES.map(({ name, x, y }, i) => (
        <path
          key={name}
          data-base={name}
          data-on={now.bases[i]}
          d={`M${x} ${y - 31}l62 31-62 31-62-31Z`}
          fill={now.bases[i] ? "#ff7a00" : "#8c8c8c"}
        />
      ))}
    </svg>
    <div style={{ ...at(128, 190, 568, 250), border: `9px solid ${news.theme.base}` }}>
      {SIDES.map((side) => {
        const isOffence = (now.half === "top") === (side === "first");
        return (
          <div
            key={side}
            data-offence={isOffence}
            style={{
              ...row,
              height: 116,
              background: "white",
              borderBottom: side === "first" ? "4px solid #666" : undefined,
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                width: 38,
                height: "100%",
                flexShrink: 0,
                background: isOffence ? news.theme.accent : undefined,
              }}
            />
            <Fit text={teams[side].shortName} size={82} width={376} isSpread />
            <div
              style={{
                ...center,
                flex: 1,
                height: "100%",
                borderLeft: "4px solid #666",
                fontFamily: NEWS_NUMBER_FONT,
                fontSize: 100,
              }}
            >
              {side === "first" ? now.scoreFirst : now.scoreLast}
            </div>
          </div>
        );
      })}
    </div>
    <div
      style={{
        ...at(115, 100, 594, 94),
        ...row,
        justifyContent: "space-around",
        background: "black",
        borderRadius: 28,
        color: news.theme.label,
      }}
    >
      <Counted n={now.inning} unit={now.half === "top" ? "回オモテ" : "回ウラ"} size={84} />
      <Counted n={now.outs} unit="アウト" size={84} />
    </div>
  </div>
);

const Final = ({ news, teams, logo, final }: PartProps & { final: FinalResult }) => {
  const score = (side: Side) => (
    <span
      data-won={final.winner === side}
      style={{
        width: 230,
        textAlign: "center",
        color: final.winner === side ? news.theme.label : undefined,
      }}
    >
      {final[side]}
    </span>
  );
  const divider = <div style={{ width: 4, height: "100%", background: "#777" }} />;
  return (
    <div
      style={{
        ...at(70, 1222, 2420, 210),
        ...row,
        justifyContent: "space-between",
        background: "#2b2a26",
        borderLeft: `76px solid ${teams.first.color}`,
        borderRight: `76px solid ${teams.last.color}`,
        borderRadius: 34,
        overflow: "hidden",
        color: "white",
      }}
    >
      <div style={{ ...center, flex: 1, gap: 30 }}>
        {logo("first", 176)}
        <Fit text={teams.first.shortName} size={126} width={440} isSpread />
      </div>
      {divider}
      <div style={{ ...center, width: 800, fontFamily: NEWS_NUMBER_FONT, fontSize: 160 }}>
        {score("first")}
        <span style={{ width: 130, height: 12, margin: "0 40px", background: "white" }} />
        {score("last")}
      </div>
      {divider}
      <div style={{ ...center, flex: 1, gap: 30 }}>
        <Fit text={teams.last.shortName} size={126} width={440} isSpread />
        {logo("last", 176)}
      </div>
    </div>
  );
};

/** 1920x1080 の画面に重ねるニュースの部品 */
export const NewsOverlay = ({ project, display, logoUrl }: Props) => {
  const { teams, news = newsSettings() } = project;
  const part: PartProps = {
    news,
    teams,
    logo: (side, size, style) => (
      <Logo team={teams[side]} url={logoUrl(side)} size={size} style={style ?? {}} />
    ),
  };
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: 2560,
        height: 1440,
        transform: `scale(${SCALE})`,
        transformOrigin: "left top",
        overflow: "hidden",
        fontFamily: NEWS_FONT,
      }}
    >
      {display.bars && <Bars {...part} />}
      {display.card && <MatchCard {...part} game={correctedGame(project)} />}
      {display.situation && <Situation {...part} now={display.situation} />}
      {display.tag && <Tag {...part} tag={display.tag} />}
      {display.band && <Band {...part} band={display.band} />}
      {display.final && <Final {...part} final={display.final} />}
    </div>
  );
};
