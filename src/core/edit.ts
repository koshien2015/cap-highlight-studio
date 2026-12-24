import type { Clip, Override, Pitch, Scene, Source } from "./schema";
import { comparePositions, sortPitches, startOf } from "./timeline";

const RESULT_DELAY_SEC = 1;

type Entry = { pitch: Pitch; previousIndex: number | null };

/** 投球を並べ直し、修正の番号が同じ投球を指し続けるようにする */
const withPitches = (scene: Scene, entries: Entry[], sources: readonly Source[]): Scene => {
  const pitches = sortPitches(
    entries.map((e) => e.pitch),
    sources,
  );
  const newIndex = new Map(entries.map((e) => [e.previousIndex, pitches.indexOf(e.pitch)]));
  const overrides = scene.overrides.flatMap((o): Override[] => {
    if (o.from.at === "start") return [o];
    const index = newIndex.get(o.from.n - 1);
    return index === undefined ? [] : [{ ...o, from: { at: o.from.at, n: index + 1 } }];
  });
  return { ...scene, pitches, overrides };
};

const entriesOf = (scene: Scene): Entry[] =>
  scene.pitches.map((pitch, previousIndex) => ({ pitch, previousIndex }));

const limit = (time: number, sourceId: string | null, sources: readonly Source[]) =>
  Math.min(time, sources.find((s) => s.id === sourceId)?.duration ?? Infinity);

export const addClip = (scene: Scene, clip: Clip, sources: readonly Source[]): Scene => {
  const at = (c: Clip) => ({ sourceId: c.sourceId, time: c.in });
  const later = scene.clips.findIndex((c) => comparePositions(at(c), at(clip), sources) > 0);
  return {
    ...scene,
    clips: scene.clips.toSpliced(later === -1 ? scene.clips.length : later, 0, clip),
  };
};

type At = { sourceId: string; time: number };

/** 前後の投球と時刻の順が合う、最初の時刻のない投球。なければ -1 */
const findWaiting = (pitches: readonly Pitch[], at: At, sources: readonly Source[]): number =>
  pitches.findIndex(
    (pitch, i) =>
      pitch.time === null &&
      pitches.every((other, j) => {
        const start = startOf(other);
        if (!start) return true;
        const order = comparePositions(start, at, sources);
        return j < i ? order <= 0 : order >= 0;
      }),
  );

/** 選んでいる投球か、順番の来た投球に時刻がなければ、そこに時刻を入れる。どちらもなければ新しく足す */
export const addPitch = (
  scene: Scene,
  at: At,
  sources: readonly Source[],
  selected: number | null = null,
): Scene => {
  const isWaiting = selected !== null && scene.pitches[selected]?.time === null;
  const index = isWaiting ? selected : findWaiting(scene.pitches, at, sources);
  if (index !== -1) return movePitch(scene, index, at, sources);

  const later = scene.pitches.findIndex((p) => {
    const start = startOf(p);
    return start !== null && comparePositions(start, at, sources) > 0;
  });
  const place = later === -1 ? scene.pitches.length : later;
  const pitch: Pitch = {
    ...at,
    resultTime: limit(at.time + RESULT_DELAY_SEC, at.sourceId, sources),
    call: "ball",
    type: scene.pitches[place - 1]?.type ?? null,
  };
  const entries = entriesOf(scene).toSpliced(place, 0, { pitch, previousIndex: null });
  return withPitches(scene, entries, sources);
};

/** 投球の時刻を変える。判定までの間隔は保つ */
export const movePitch = (
  scene: Scene,
  index: number,
  at: At,
  sources: readonly Source[],
): Scene => {
  const pitch = scene.pitches[index];
  const isShift = pitch?.sourceId === at.sourceId && pitch.time !== null;
  const patch = isShift ? { time: at.time } : { ...at, resultTime: at.time + RESULT_DELAY_SEC };
  return updatePitch(scene, index, patch, sources);
};

export const updatePitch = (
  scene: Scene,
  index: number,
  patch: Partial<Pitch>,
  sources: readonly Source[],
): Scene => {
  const entries = entriesOf(scene).map((entry, i): Entry => {
    if (i !== index) return entry;
    const { pitch } = entry;
    const next = { ...pitch, ...patch };
    // 投球を動かしたら、判定も同じだけ動かす
    if (
      patch.time != null &&
      patch.resultTime === undefined &&
      pitch.time !== null &&
      pitch.resultTime !== null
    )
      next.resultTime = pitch.resultTime + patch.time - pitch.time;
    if (next.time !== null && next.resultTime !== null)
      next.resultTime = Math.max(next.time, limit(next.resultTime, next.sourceId, sources));
    return { ...entry, pitch: next };
  });
  return withPitches(scene, entries, sources);
};

export const removePitch = (scene: Scene, index: number): Scene => {
  const overrides = scene.overrides.flatMap((o): Override[] => {
    if (o.from.at === "start" || o.from.n - 1 < index) return [o];
    if (o.from.n - 1 === index) return [];
    return [{ ...o, from: { at: o.from.at, n: o.from.n - 1 } }];
  });
  return { ...scene, pitches: scene.pitches.toSpliced(index, 1), overrides };
};
