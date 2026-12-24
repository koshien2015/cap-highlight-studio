import type { Project } from "../core/schema";
import { SCORE_FONT } from "./fontNames";

/** スコア表示と同じ、白い枠の黒い札 */
export const EventTitle = ({ main, sub }: Project["eventTitle"]) =>
  main || sub ? (
    <div
      style={{
        position: "absolute",
        left: 40,
        top: 40,
        padding: "10px 24px",
        border: "3px solid white",
        borderRadius: 12,
        background: "rgba(0,0,0,0.8)",
        color: "white",
        fontFamily: SCORE_FONT,
        fontWeight: 700,
        whiteSpace: "pre",
      }}
    >
      {main && <div style={{ fontSize: 34, lineHeight: "46px" }}>{main}</div>}
      {sub && <div style={{ fontSize: 24, lineHeight: "34px" }}>{sub}</div>}
    </div>
  ) : null;
