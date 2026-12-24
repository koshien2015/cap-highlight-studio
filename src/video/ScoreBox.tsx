import type { CSSProperties, ReactNode } from "react";
import type { ScoreDisplay } from "../core/display";
import type { Project } from "../core/schema";
import { SCORE_FONT, SCORE_NUMBER_FONT } from "./fontNames";
import { fitScale } from "./fit";

/**
 * scoresheet の配信用オーバーレイ（components/GameScoreDisplay.tsx）と同じ見た目。
 * 寸法は元のパーツの値のまま書き、全体を拡大する。
 * 球種と打席結果は元のパーツにないので、投手と打者の行の右端に足している。
 */
const SCALE = 2.2;
const MARGIN = 40;
const WIDTH = 178;
const AMBER = "#ffba3b";

const DOTS = [
  { kind: "ball", label: "B", max: 4, color: "#43c628" },
  { kind: "strike", label: "S", max: 3, color: "#e1b425" },
  { kind: "out", label: "O", max: 3, color: "#e1302d" },
] as const;
const BASES = [
  { name: "first", left: 42, top: 18 },
  { name: "second", left: 26, top: 10 },
  { name: "third", left: 8, top: 18 },
] as const;
const DIAMOND = "rotate(135deg) skew(20deg, 20deg)";

type FitTextProps = { text: string; size: number; width: number; style?: CSSProperties };

/** 決めた幅に収まるように、長いときだけ横に縮める */
const FitText = ({ text, size, width, style }: FitTextProps) => (
  <span
    style={{
      display: "block",
      fontSize: size,
      whiteSpace: "pre",
      transform: `scaleX(${fitScale(text, size, width)})`,
      transformOrigin: "left",
      ...style,
    }}
  >
    {text}
  </span>
);

type TeamRowProps = {
  side: "first" | "last";
  name: string;
  color: string;
  score: number;
  isOffence: boolean;
};

const TeamRow = ({ side, name, color, score, isOffence }: TeamRowProps) => (
  <div
    data-offence={isOffence}
    style={{
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "0 4px 0 5px",
      borderLeft: `5px solid ${color}`,
      borderBottom: side === "first" ? "1px solid #cccccc" : undefined,
      background: isOffence ? "#ffe0e0" : "white",
    }}
  >
    <span style={{ width: 58 }}>
      <FitText text={name} size={14} width={58} />
    </span>
    <span
      data-part={`score-${side}`}
      style={{ fontFamily: SCORE_NUMBER_FONT, fontSize: 22, minWidth: 22, textAlign: "center" }}
    >
      {score}
    </span>
  </div>
);

const Bases = ({ bases }: Pick<ScoreDisplay, "bases">) => (
  <div style={{ position: "relative", width: 64, height: 48 }}>
    <div
      style={{
        position: "absolute",
        left: 11,
        top: 4,
        width: 40,
        height: 40,
        boxSizing: "border-box",
        border: "2px solid rgba(255,255,255,0.6)",
        borderRadius: 5,
        transform: DIAMOND,
      }}
    />
    {BASES.map(({ name, left, top }, i) => (
      <div
        key={name}
        data-base={name}
        data-on={bases[i]}
        style={{
          position: "absolute",
          left,
          top,
          width: 14,
          height: 14,
          borderRadius: 3,
          transform: DIAMOND,
          background: bases[i] ? AMBER : "#595959",
          boxShadow: bases[i] ? "0 0 8px rgba(255,186,59,0.8)" : undefined,
        }}
      />
    ))}
  </div>
);

const Lamps = ({ counts }: { counts: Record<(typeof DOTS)[number]["kind"], number> }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
    {DOTS.map(({ kind, label, max, color }) => (
      <div key={kind} style={{ display: "flex", alignItems: "center", gap: 2, height: 14 }}>
        <span style={{ fontSize: 14, minWidth: 12, color: "white" }}>{label}</span>
        {Array.from({ length: max }, (_, i) => {
          const isOn = i < counts[kind];
          return (
            <span
              key={i}
              data-dot={kind}
              data-on={isOn}
              style={{
                width: 12,
                height: 12,
                boxSizing: "border-box",
                borderRadius: "50%",
                border: `1px solid ${isOn ? color : "rgba(255,255,255,0.3)"}`,
                background: isOn ? color : "rgba(255,255,255,0.1)",
              }}
            />
          );
        })}
      </div>
    ))}
  </div>
);

type PlayerRowProps = { label: string; name: string; hasNote: boolean; children: ReactNode };

const PlayerRow = ({ label, name, hasNote, children }: PlayerRowProps) => (
  <div style={{ display: "flex", alignItems: "center", gap: 5, height: 23 }}>
    <span
      style={{
        width: 15,
        borderRadius: 2,
        background: "#ff0000",
        fontSize: 11,
        lineHeight: "15px",
        textAlign: "center",
      }}
    >
      {label}
    </span>
    <span style={{ flex: 1, minWidth: 0 }}>
      <FitText text={name} size={14} width={hasNote ? 86 : 144} />
    </span>
    {children}
  </div>
);

const NOTE_WIDTH = 54;

export const ScoreBox = ({
  display: d,
  teams,
}: {
  display: ScoreDisplay;
  teams: Project["teams"];
}) => {
  const count = d.statusKind === "count" ? /^(\d)-(\d)$/.exec(d.status) : null;
  const counts = { ball: Number(count?.[1] ?? 0), strike: Number(count?.[2] ?? 0), out: d.outs };
  // ランプで表せる普通のカウントは、文字にしない
  const note = count ? "" : d.status;
  return (
    <div
      style={{
        position: "absolute",
        right: MARGIN,
        bottom: MARGIN,
        width: WIDTH,
        transform: `scale(${SCALE})`,
        transformOrigin: "right bottom",
        fontFamily: SCORE_FONT,
        fontWeight: 700,
        lineHeight: 1.2,
      }}
    >
      <div
        style={{
          display: "flex",
          height: 118,
          boxSizing: "border-box",
          border: "2px solid white",
          borderRadius: 6,
          overflow: "hidden",
          background: "#141414",
          color: "black",
        }}
      >
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <div
            style={{
              height: 26,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "white",
              borderBottom: "1px solid #cccccc",
              fontSize: 14,
            }}
          >
            {`${d.inning}回${d.half === "top" ? "表" : "ウラ"}`}
          </div>
          <TeamRow
            side="first"
            name={teams.first.shortName}
            color={teams.first.color}
            score={d.scoreFirst}
            isOffence={d.half === "top"}
          />
          <TeamRow
            side="last"
            name={teams.last.shortName}
            color={teams.last.color}
            score={d.scoreLast}
            isOffence={d.half === "bottom"}
          />
        </div>
        <div
          style={{
            width: 76,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 5,
          }}
        >
          <Bases bases={d.bases} />
          <Lamps counts={counts} />
        </div>
      </div>
      <div
        style={{
          marginTop: 4,
          padding: "2px 5px",
          border: "1px solid white",
          borderRadius: 4,
          background: "rgba(0,0,0,0.9)",
          color: "white",
        }}
      >
        <PlayerRow label="P" name={d.pitcherName} hasNote={d.pitchType !== ""}>
          {d.pitchType && (
            <FitText
              text={d.pitchType}
              size={12}
              width={NOTE_WIDTH}
              style={{ color: AMBER, transformOrigin: "right" }}
            />
          )}
        </PlayerRow>
        <PlayerRow label="B" name={`${d.orderLabel}${d.batterName}`} hasNote={note !== ""}>
          {note && (
            <span
              data-kind={d.statusKind}
              style={{
                padding: "0 6px",
                borderRadius: 3,
                background: d.statusKind === "result" ? AMBER : "white",
                color: "black",
              }}
            >
              <FitText text={note} size={15} width={NOTE_WIDTH - 12} />
            </span>
          )}
        </PlayerRow>
      </div>
    </div>
  );
};
