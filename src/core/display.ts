import { applyCorrections } from "./corrections";
import { countAfter } from "./count";
import { DEFAULT_PITCH_TYPE_LABELS, RESULT_LABELS } from "./labels";
import type { Bases, Game, Half, Override, Pitch, Project } from "./schema";
import { comparePositions, resultOf, sortPitches, startOf, type Position } from "./timeline";

export type ScoreDisplay = {
  pitcherName: string;
  batterName: string;
  orderLabel: string;
  pitchType: string;
  scoreFirst: number;
  scoreLast: number;
  bases: Bases;
  half: Half;
  inning: number;
  outs: number;
  status: string;
  statusKind: "none" | "count" | "result";
  /** 「このシーンだけ」の修正が効いている項目 */
  overridden: Override["field"][];
};

/** 打席結果が出たら、打席後の状態に譲る項目 */
export const ENDS_AT_RESULT: ReadonlySet<Override["field"]> = new Set([
  "outs",
  "bases",
  "scoreFirst",
  "scoreLast",
  "status",
]);

const correctedGames = new WeakMap<Project, Game>();
/** 毎コマ呼ばれるので、同じ編集データの計算結果は使い回す */
export const correctedGame = (project: Project): Game | null => {
  if (!project.game) return null;
  const cached = correctedGames.get(project);
  if (cached) return cached;
  const game = applyCorrections(project.game, project.corrections);
  correctedGames.set(project, game);
  return game;
};

export const displayAt = (
  project: Project,
  sceneId: string,
  clipIndex: number,
  sourceTime: number,
): ScoreDisplay => {
  const clip = project.scenes.find((s) => s.id === sceneId)?.clips[clipIndex];
  if (!clip) throw new Error(`範囲が見つかりません: ${sceneId}`);
  return displayFor(project, sceneId, { sourceId: clip.sourceId, time: sourceTime }, clip.in);
};

/** 編集中の動画の位置での表示。どの範囲にも入っていなければ、動画の先頭からの続きとして扱う */
export const displayAtPosition = (
  project: Project,
  sceneId: string,
  now: Position,
): ScoreDisplay => {
  const clip = project.scenes
    .find((s) => s.id === sceneId)
    ?.clips.find((c) => c.sourceId === now.sourceId && c.in <= now.time && now.time < c.out);
  return displayFor(project, sceneId, now, clip?.in ?? 0);
};

const displayFor = (
  project: Project,
  sceneId: string,
  now: Position,
  clipIn: number,
): ScoreDisplay => {
  const game = correctedGame(project);
  const scene = project.scenes.find((s) => s.id === sceneId);
  const atBat = game?.atBats.find((a) => a.id === scene?.atBatId);
  if (!game || !scene || !atBat) throw new Error(`シーンが見つかりません: ${sceneId}`);

  const clipStart: Position = { sourceId: now.sourceId, time: clipIn };
  const reached = (at: Position | null, by: Position) =>
    at !== null && comparePositions(at, by, project.sources) <= 0;

  const pitches = sortPitches(scene.pitches, project.sources);
  const isResolved = (pitch: Pitch): boolean => {
    if (startOf(pitch)) return reached(resultOf(pitch), now);
    const index = pitches.indexOf(pitch);
    const next = pitches.slice(index + 1).find(startOf);
    if (!next) return false;
    if (reached(startOf(next), now)) return true;
    const previous = pitches.slice(0, index).findLast(startOf);
    return !previous || reached(resultOf(previous), clipStart);
  };
  const isThrown = (pitch: Pitch) =>
    startOf(pitch) ? reached(startOf(pitch), now) : isResolved(pitch);

  const last = pitches.at(-1);
  const isOver = last !== undefined && isResolved(last);
  const state = isOver ? atBat.after : atBat.before;

  const count = countAfter(
    scene.startCount,
    pitches.filter(isResolved).map((p) => p.call),
  );
  const hasCount =
    pitches.some(isResolved) || scene.startCount.ball > 0 || scene.startCount.strike > 0;
  const status = isOver
    ? (RESULT_LABELS[atBat.resultCode ?? 0] ?? "")
    : hasCount
      ? `${count.ball}-${count.strike}`
      : "";

  const shown = pitches.findLast((p) => {
    const at = startOf(p);
    return at !== null && at.sourceId === now.sourceId && at.time >= clipIn && at.time <= now.time;
  });
  const typeKey = shown?.type?.toString();
  const pitchType =
    typeKey === undefined
      ? ""
      : (project.pitchTypeLabels[typeKey] ?? DEFAULT_PITCH_TYPE_LABELS[typeKey] ?? "");

  const display: ScoreDisplay = {
    pitcherName: game.players[String(atBat.pitcherId)] ?? "",
    batterName: game.players[String(atBat.batterId)] ?? "",
    orderLabel: `${atBat.order}.`,
    pitchType,
    scoreFirst: state.score.first,
    scoreLast: state.score.last,
    bases: state.outs === 3 ? [false, false, false] : state.bases,
    half: atBat.half,
    inning: atBat.inning,
    outs: state.outs,
    status,
    statusKind: status === "" ? "none" : isOver ? "result" : "count",
    overridden: [],
  };

  const isActive = ({ from, field }: Override): boolean => {
    const pitch = from.at === "start" ? undefined : scene.pitches[from.n - 1];
    if (from.at !== "start") {
      if (!pitch) return false;
      if (!(from.at === "pitch" ? isThrown(pitch) : isResolved(pitch))) return false;
    }
    const isFromFinalResult = from.at === "result" && pitch === last;
    return !(isOver && ENDS_AT_RESULT.has(field) && !isFromFinalResult);
  };

  const overridden = new Set<Override["field"]>();
  for (const override of scene.overrides) {
    if (!isActive(override)) continue;
    Object.assign(display, { [override.field]: override.value });
    overridden.add(override.field);
  }
  if (overridden.has("status"))
    display.statusKind = display.status === "" ? "none" : isOver ? "result" : "count";
  return { ...display, overridden: [...overridden] };
};
