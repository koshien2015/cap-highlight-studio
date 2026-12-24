import { correctedGame, ENDS_AT_RESULT } from "./display";
import type {
  AtBat,
  AtBatCorrection,
  Bases,
  Override,
  OverrideFrom,
  Project,
  Scene,
} from "./schema";
import { omit } from "./omit";
import { comparePositions, resultOf, sortPitches, startOf, type Position } from "./timeline";

export type Field = Override["field"];
export type SceneFix = Override extends infer O
  ? O extends Override
    ? Omit<O, "from">
    : never
  : never;
export type GameFix =
  | { field: "pitcherName" | "batterName"; value: string }
  | {
      field: "pitcherId" | "batterId" | "resultCode" | "outs" | "scoreFirst" | "scoreLast";
      value: number;
    }
  | { field: "bases"; value: Bases };

/** 今までに起きた中で一番後の「打席の始まり・投球・判定」 */
export const fromAt = (project: Project, scene: Scene, now: Position): OverrideFrom => {
  let latest: { from: OverrideFrom; at: Position | null } = { from: { at: "start" }, at: null };
  scene.pitches.forEach((pitch, i) => {
    for (const at of ["pitch", "result"] as const) {
      const position = at === "pitch" ? startOf(pitch) : resultOf(pitch);
      if (!position || comparePositions(position, now, project.sources) > 0) continue;
      if (latest.at && comparePositions(position, latest.at, project.sources) < 0) continue;
      latest = { from: { at, n: i + 1 }, at: position };
    }
  });
  return latest.from;
};

/** 打席結果が出た後か */
export const isOverAt = (project: Project, scene: Scene, now: Position): boolean => {
  const last = sortPitches(scene.pitches, project.sources).at(-1);
  const result = last ? resultOf(last) : null;
  return result !== null && comparePositions(result, now, project.sources) <= 0;
};

const orderOf = (from: OverrideFrom) =>
  from.at === "start" ? 0 : from.n * 2 - (from.at === "pitch" ? 1 : 0);

const updateScene = (project: Project, sceneId: string, fn: (scene: Scene) => Scene): Project => ({
  ...project,
  scenes: project.scenes.map((s) => (s.id === sceneId ? fn(s) : s)),
});

export const fixScene = (
  project: Project,
  sceneId: string,
  now: Position,
  fix: SceneFix,
): Project =>
  updateScene(project, sceneId, (scene) => {
    const from = fromAt(project, scene, now);
    const others = scene.overrides.filter(
      (o) => o.field !== fix.field || orderOf(o.from) !== orderOf(from),
    );
    // 並びの後のものが勝つので、時刻の順に保つ
    const overrides = [...others, { ...fix, from }].sort(
      (a, b) => orderOf(a.from) - orderOf(b.from),
    );
    return { ...scene, overrides };
  });

const atBatOf = (project: Project, sceneId: string): AtBat | undefined => {
  const id = project.scenes.find((s) => s.id === sceneId)?.atBatId;
  return correctedGame(project)?.atBats.find((a) => a.id === id);
};

const setAtBat = (project: Project, id: string, correction: AtBatCorrection): Project => {
  const rest = omit(project.corrections.atBats, id);
  const isEmpty = Object.keys(correction).length === 0;
  const atBats = isEmpty ? rest : { ...rest, [id]: correction };
  return { ...project, corrections: { ...project.corrections, atBats } };
};

const SIDE = { scoreFirst: "first", scoreLast: "last" } as const;

export const fixGame = (project: Project, sceneId: string, fix: GameFix): Project => {
  const atBat = atBatOf(project, sceneId);
  if (!atBat) return project;
  const current = project.corrections.atBats[atBat.id] ?? {};
  const setAfter = (after: AtBatCorrection["after"]) =>
    setAtBat(project, atBat.id, { ...current, after: { ...current.after, ...after } });
  switch (fix.field) {
    case "pitcherName":
    case "batterName": {
      const id = fix.field === "batterName" ? atBat.batterId : atBat.pitcherId;
      if (id === null) return project;
      const players = { ...project.corrections.players, [String(id)]: fix.value };
      return { ...project, corrections: { ...project.corrections, players } };
    }
    case "pitcherId":
    case "batterId":
    case "resultCode":
      return setAtBat(project, atBat.id, { ...current, [fix.field]: fix.value });
    case "outs":
      return setAfter({ outs: fix.value });
    case "bases":
      return setAfter({ bases: fix.value });
    case "scoreFirst":
    case "scoreLast":
      return setAfter({ score: { ...current.after?.score, [SIDE[fix.field]]: fix.value } });
  }
};

/** 項目に効いている試合全体の修正を外した編集データ。なければ null */
const withoutGameFix = (project: Project, sceneId: string, field: Field): Project | null => {
  const atBat = atBatOf(project, sceneId);
  if (!atBat) return null;
  const current = project.corrections.atBats[atBat.id] ?? {};

  if (field === "batterName" || field === "pitcherName") {
    const key = field === "batterName" ? "batterId" : "pitcherId";
    if (current[key] !== undefined) {
      return setAtBat(project, atBat.id, omit(current, key));
    }
    const { [String(atBat[key])]: name, ...players } = project.corrections.players;
    return name === undefined
      ? null
      : { ...project, corrections: { ...project.corrections, players } };
  }
  if (field === "status") {
    const { resultCode, ...rest } = current;
    return resultCode === undefined ? null : setAtBat(project, atBat.id, rest);
  }
  if (field === "orderLabel" || field === "pitchType") return null;

  const { after = {}, ...others } = current;
  let next: NonNullable<AtBatCorrection["after"]>;
  if (field === "outs" || field === "bases") {
    if (after[field] === undefined) return null;
    next = omit(after, field);
  } else {
    if (after.score?.[SIDE[field]] === undefined) return null;
    const { score, ...rest } = after;
    const scores = omit(score ?? {}, SIDE[field]);
    next = Object.keys(scores).length > 0 ? { ...rest, score: scores } : rest;
  }
  return setAtBat(
    project,
    atBat.id,
    Object.keys(next).length > 0 ? { ...others, after: next } : others,
  );
};

/** その時点の表示に効いている「このシーンだけ」の修正を除いたもの */
const withoutActive = (project: Project, scene: Scene, now: Position, field: Field): Override[] => {
  const latest = orderOf(fromAt(project, scene, now));
  // 打席結果が出た後は、結果の時点の修正だけが効いている
  const isEnded = ENDS_AT_RESULT.has(field) && isOverAt(project, scene, now);
  const earliest = isEnded ? scene.pitches.length * 2 : 0;
  return scene.overrides.filter((o) => {
    const order = orderOf(o.from);
    return o.field !== field || order < earliest || order > latest;
  });
};

/** 今の表示に効いている修正を1つ外す。「このシーンだけ」が先、なければ「試合全体」 */
export const resetField = (
  project: Project,
  sceneId: string,
  now: Position,
  field: Field,
): Project => {
  const scene = project.scenes.find((s) => s.id === sceneId);
  if (!scene) return project;
  const overrides = withoutActive(project, scene, now, field);
  if (overrides.length < scene.overrides.length)
    return updateScene(project, sceneId, (s) => ({ ...s, overrides }));
  // 打席後の値の修正は、結果が出るまでは表示に出ていない
  if (ENDS_AT_RESULT.has(field) && !isOverAt(project, scene, now)) return project;
  return withoutGameFix(project, sceneId, field) ?? project;
};

export const isFixed = (project: Project, sceneId: string, now: Position, field: Field): boolean =>
  resetField(project, sceneId, now, field) !== project;
