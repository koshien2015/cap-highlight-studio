import type { Clip, Pitch, Project, Source } from "./schema";

export type FrameClip = {
  /** opening と closing は、ニュースの冒頭と整列の映像。sceneId は空 */
  kind: "scene" | "opening" | "closing";
  sceneId: string;
  clipIndex: number;
  from: number;
  durationInFrames: number;
  trimBefore: number;
  sourceId: string;
  focus?: number;
};
export type Timeline = { clips: FrameClip[]; durationInFrames: number };

export const buildTimeline = (project: Pick<Project, "scenes" | "output" | "news">): Timeline => {
  const { fps } = project.output;
  const clips: FrameClip[] = [];
  let from = 0;
  const add = (kind: FrameClip["kind"], sceneId: string, clip: Clip, clipIndex: number) => {
    const durationInFrames = Math.max(1, Math.round((clip.out - clip.in) * fps));
    const trimBefore = Math.round(clip.in * fps);
    const { sourceId } = clip;
    const focus = clip.focus === undefined ? {} : { focus: clip.focus };
    clips.push({
      kind,
      sceneId,
      clipIndex,
      from,
      durationInFrames,
      trimBefore,
      sourceId,
      ...focus,
    });
    from += durationInFrames;
  };
  const { opening, closing } = project.news ?? {};
  if (opening) add("opening", "", opening, 0);
  for (const scene of project.scenes) scene.clips.forEach((c, i) => add("scene", scene.id, c, i));
  if (closing) add("closing", "", closing, 0);
  return { clips, durationInFrames: from };
};

export type Position = { sourceId: string; time: number };

/** 動画の順、時刻の順で比べる。試合が複数の動画に分かれていても前後が決まる */
export const comparePositions = (a: Position, b: Position, sources: readonly Source[]): number => {
  const index = (id: string) => sources.findIndex((s) => s.id === id);
  return index(a.sourceId) - index(b.sourceId) || a.time - b.time;
};

export const startOf = (pitch: Pitch): Position | null =>
  pitch.sourceId !== null && pitch.time !== null
    ? { sourceId: pitch.sourceId, time: pitch.time }
    : null;

export const resultOf = (pitch: Pitch): Position | null =>
  pitch.sourceId !== null && pitch.time !== null && pitch.resultTime !== null
    ? { sourceId: pitch.sourceId, time: pitch.resultTime }
    : null;

/** 時刻のない投球は、元の並びで次にある時刻付きの投球の直前に置く */
export const sortPitches = (pitches: readonly Pitch[], sources: readonly Source[]): Pitch[] => {
  const groups: { at: Position; items: Pitch[] }[] = [];
  let waiting: Pitch[] = [];
  for (const pitch of pitches) {
    const at = startOf(pitch);
    waiting.push(pitch);
    if (!at) continue;
    groups.push({ at, items: waiting });
    waiting = [];
  }
  groups.sort((a, b) => comparePositions(a.at, b.at, sources));
  return [...groups.flatMap((g) => g.items), ...waiting];
};
