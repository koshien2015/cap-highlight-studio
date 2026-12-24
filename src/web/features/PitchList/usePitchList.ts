import { movePitch, removePitch, updatePitch } from "../../../core/edit";
import { DEFAULT_PITCH_TYPE_LABELS } from "../../../core/labels";
import type { Pitch, Project, Scene } from "../../../core/schema";
import type { Position } from "../../../core/timeline";

export type PitchListProps = {
  project: Project;
  scene: Scene;
  position: Position;
  selectedPitch: number | null;
  onSelectPitch: (index: number | null) => void;
  onSeek: (position: Position) => void;
  onUpdateScene: (fn: (scene: Scene) => Scene) => void;
};

export const usePitchList = ({
  project,
  position,
  onSelectPitch,
  onUpdateScene,
}: PitchListProps) => {
  const { sources } = project;
  const labels = { ...DEFAULT_PITCH_TYPE_LABELS, ...project.pitchTypeLabels };
  return {
    types: Object.entries(labels).map(([value, label]) => ({ value, label: label || "不明" })),
    patch: (index: number, patch: Partial<Pitch>) =>
      onUpdateScene((s) => updatePitch(s, index, patch, sources)),
    moveToNow: (index: number) => onUpdateScene((s) => movePitch(s, index, position, sources)),
    remove: (index: number) => {
      onSelectPitch(null);
      onUpdateScene((s) => removePitch(s, index));
    },
    /** 今の時刻が、その投球の動画の上にあるか */
    canUseNow: (sourceId: string | null) => sourceId === position.sourceId,
    setStartCount: (patch: Partial<Scene["startCount"]>) =>
      onUpdateScene((s) => ({ ...s, startCount: { ...s.startCount, ...patch } })),
    removeClip: (index: number) =>
      onUpdateScene((s) => ({ ...s, clips: s.clips.toSpliced(index, 1) })),
    setClipEdge: (index: number, edge: "in" | "out") =>
      onUpdateScene((s) => ({
        ...s,
        clips: s.clips.map((c, i) => (i === index ? { ...c, [edge]: position.time } : c)),
      })),
    canSetEdge: (index: number, edge: "in" | "out", clips: Scene["clips"]) => {
      const clip = clips[index];
      if (!clip || clip.sourceId !== position.sourceId) return false;
      return edge === "in" ? position.time < clip.out : position.time > clip.in;
    },
  };
};
