import { correctedGame, displayAt, type ScoreDisplay } from "./display";
import type { AtBat, Game, Project } from "./schema";
import type { FrameClip, Timeline } from "./timeline";

export type Side = "first" | "last";
export type NameTag = { side: "left" | "right"; name: string; label: string; team: Side };
export type ScoreBand = {
  inning: number;
  half: AtBat["half"];
  name: string;
  label: string;
  team: Side;
  first: string;
  last: string;
  /** 点の入ったチーム */
  scored: Side;
};
export type FinalResult = { first: string; last: string; winner: Side | null };
export type NewsDisplay = {
  /** 対戦カード */
  card: boolean;
  /** 上の対戦名と見出し */
  bars: boolean;
  tag: NameTag | null;
  situation: ScoreDisplay | null;
  band: ScoreBand | null;
  final: FinalResult | null;
};

/** 冒頭や整列の映像がないときに、本編に重ねる長さ */
const CARD_SEC = 5;
const FINAL_SEC = 4;

export const batting = ({ half }: Pick<AtBat, "half">): Side => (half === "top" ? "first" : "last");
export const fielding = (atBat: Pick<AtBat, "half">): Side =>
  batting(atBat) === "first" ? "last" : "first";

/** 点が入った理由。打者の結果でなければ、バッテリーエラーとみなす */
export const scoreLabel = ({ resultCode, before, after }: AtBat): string => {
  // 押し出しなら満塁のまま。塁が空いていれば、その前に暴投などで走者がかえっている
  const isLoaded = before.bases.every(Boolean) && after.bases.every(Boolean);
  switch (resultCode) {
    case 8:
      return "ホームラン";
    case 5:
    case 6:
    case 7:
      return "タイムリー";
    case 2:
    case 17:
      return isLoaded ? "押し出し四球" : BATTERY;
    case 12:
      return isLoaded ? "押し出し死球" : BATTERY;
    case 9:
    case 13:
    case 14:
      return "エラー";
    case 3:
    case 10:
      return "ゴロ";
    case 4:
    case 15:
      return "フライ";
    default:
      return BATTERY;
  }
};
export const BATTERY = "バッテリーエラー";

/** 後攻が最後の打席で勝ち越して終わった試合の、最後の打席 */
export const walkOff = (game: Game): AtBat | null => {
  const last = game.atBats.at(-1);
  if (last?.half !== "bottom") return null;
  const { before, after } = last;
  return before.score.last <= before.score.first && after.score.last > after.score.first
    ? last
    : null;
};

export const finalResult = (game: Game): FinalResult | null => {
  const score = game.atBats.at(-1)?.after.score;
  if (!score) return null;
  return {
    first: String(score.first),
    last: `${score.last}${walkOff(game) ? "x" : ""}`,
    winner: score.first === score.last ? null : score.first > score.last ? "first" : "last",
  };
};

export const starters = (game: Game): Record<Side, string> => {
  const pitcher = (half: AtBat["half"]) =>
    game.players[String(game.atBats.find((a) => a.half === half)?.pitcherId)] ?? "";
  return { first: pitcher("bottom"), last: pitcher("top") };
};

const bandAt = (project: Project, clip: FrameClip, now: ScoreDisplay): ScoreBand | null => {
  const scene = project.scenes.find((s) => s.id === clip.sceneId);
  const game = correctedGame(project);
  const atBat = game?.atBats.find((a) => a.id === scene?.atBatId);
  if (!scene || !game || !atBat) return null;
  // 打席の途中から見せる場面では、始まりの得点を overrides で直してある
  const startScore = (field: "scoreFirst" | "scoreLast", score: number) =>
    scene.overrides.findLast((o) => o.field === field && o.from.at === "start")?.value ?? score;
  const { score } = atBat.before;
  if (
    now.scoreFirst === startScore("scoreFirst", score.first) &&
    now.scoreLast === startScore("scoreLast", score.last)
  )
    return null;

  // 打席の途中の進塁で入った点を除いて、打席結果でも点が入ったか
  const lastPitch = scene.pitches.length;
  const team = batting(atBat);
  const field = team === "first" ? "scoreFirst" : "scoreLast";
  const midway = scene.overrides.findLast(
    (o) => o.field === field && !(o.from.at === "result" && o.from.n === lastPitch),
  );
  const isByResult = now.statusKind === "result" && now[field] !== (midway?.value ?? score[team]);
  const label = isByResult ? scoreLabel(atBat) : BATTERY;
  const isWalkOff = now.statusKind === "result" && walkOff(game) === atBat;
  return {
    inning: now.inning,
    half: now.half,
    name: label === BATTERY ? "" : now.batterName,
    label: scene.news?.band ?? label,
    team,
    first: String(now.scoreFirst),
    last: `${now.scoreLast}${isWalkOff ? "x" : ""}`,
    scored: team,
  };
};

const NOTHING: NewsDisplay = {
  card: false,
  bars: false,
  tag: null,
  situation: null,
  band: null,
  final: null,
};

/** そのコマで出すニュースの部品。isWhole は、1場面だけでなく全体を作っているとき */
export const newsAt = (
  project: Project,
  { clips, durationInFrames }: Timeline,
  frame: number,
  isWhole: boolean,
): NewsDisplay => {
  const { fps } = project.output;
  const clip = clips.findLast((c) => c.from <= frame);
  const game = correctedGame(project);
  if (!clip || !game) return NOTHING;
  if (clip.kind === "opening") return { ...NOTHING, card: true };
  if (clip.kind === "closing") return { ...NOTHING, bars: true, final: finalResult(game) };

  const isFinal =
    isWhole && !project.news?.closing && frame >= durationInFrames - Math.round(FINAL_SEC * fps);
  if (isFinal) return { ...NOTHING, bars: true, final: finalResult(game) };

  const time = (clip.trimBefore + frame - clip.from) / fps;
  const now = displayAt(project, clip.sceneId, clip.clipIndex, time);
  const band = bandAt(project, clip, now);
  if (band) return { ...NOTHING, bars: true, band };

  const card = isWhole && !project.news?.opening && frame < CARD_SEC * fps;
  const scene = project.scenes.find((s) => s.id === clip.sceneId);
  const atBat = game.atBats.find((a) => a.id === scene?.atBatId);
  const situation = scene?.news?.situation && !card ? now : null;
  const tag = scene?.news?.tag;
  return {
    ...NOTHING,
    card,
    bars: !card,
    situation,
    tag:
      tag && atBat
        ? {
            side: situation ? "left" : "right",
            name: tag.who === "pitcher" ? now.pitcherName : now.batterName,
            label: tag.label,
            team: tag.who === "pitcher" ? fielding(atBat) : batting(atBat),
          }
        : null,
  };
};
