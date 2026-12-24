import type { AtBat, Override, Pitch, Project, Scene } from "./schema";

/** 暴投などで、全走者が1つ進んだものとして途中の状態を作る。違うときは画面で直す */
const advanceOverrides = (atBat: AtBat): Override[] => {
  let { bases } = atBat.before;
  const side = atBat.half === "top" ? "first" : "last";
  let runs = atBat.before.score[side];
  // 最後の球の進塁は、打席後の状態に含まれている
  return atBat.importedPitches.slice(0, -1).flatMap((pitch, i): Override[] => {
    if (!pitch.advance) return [];
    const from = { at: "result" as const, n: i + 1 };
    const [first, second, third] = bases;
    bases = [false, first, second];
    if (third) runs += 1;
    return [
      { from, field: "bases", value: bases },
      ...(third
        ? [{ from, field: side === "first" ? "scoreFirst" : "scoreLast", value: runs } as const]
        : []),
    ];
  });
};

const newScene = (atBat: AtBat): Scene => ({
  id: atBat.id,
  atBatId: atBat.id,
  clips: [],
  pitches: atBat.importedPitches.map(({ call, type }): Pitch => ({
    sourceId: null,
    time: null,
    resultTime: null,
    call,
    type,
  })),
  startCount: { ball: 0, strike: 0 },
  overrides: advanceOverrides(atBat),
});

/** 試合の順で、その打席より後の打席が初めて出てくる場所の前に入れる */
export const addScene = (project: Project, atBatId: string): Project => {
  const atBats = project.game?.atBats ?? [];
  const order = (id: string) => atBats.findIndex((a) => a.id === id);
  const atBat = atBats[order(atBatId)];
  if (!atBat || project.scenes.some((s) => s.atBatId === atBatId)) return project;
  const previous = project.scenes.findLastIndex((s) => order(s.atBatId) < order(atBatId));
  return { ...project, scenes: project.scenes.toSpliced(previous + 1, 0, newScene(atBat)) };
};

export const removeScene = (project: Project, atBatId: string): Project => ({
  ...project,
  scenes: project.scenes.filter((s) => s.atBatId !== atBatId),
});

export const isSceneEmpty = (scene: Scene): boolean =>
  scene.clips.length === 0 && scene.pitches.every((p) => p.time === null);

export const isSourceUsed = (
  project: Pick<Project, "scenes" | "news">,
  sourceId: string,
): boolean =>
  project.news?.opening?.sourceId === sourceId ||
  project.news?.closing?.sourceId === sourceId ||
  project.scenes.some(
    (s) =>
      s.clips.some((c) => c.sourceId === sourceId) ||
      s.pitches.some((p) => p.sourceId === sourceId),
  );
