import type { PlayerRef } from "@remotion/player";
import { useCallback, useMemo, useState } from "react";
import type { Project } from "../../../core/schema";
import { buildTimeline, type Position } from "../../../core/timeline";
import { selectScenes } from "../../../video/props";

export const usePreviewPlayer = (
  project: Project,
  sceneId: string | undefined,
  onPosition: (sceneId: string, position: Position) => void,
) => {
  const { clips, durationInFrames } = useMemo(
    () => buildTimeline(selectScenes(project, sceneId)),
    [project, sceneId],
  );
  const { fps } = project.output;
  const [player, setPlayer] = useState<PlayerRef | null>(null);

  // できあがりの位置を、元の動画の位置に直して伝える
  const report = useCallback(
    (frame: number) => {
      const clip = clips.findLast((c) => c.from <= frame);
      if (clip?.kind === "scene")
        onPosition(clip.sceneId, {
          sourceId: clip.sourceId,
          time: (clip.trimBefore + frame - clip.from) / fps,
        });
    },
    [clips, fps, onPosition],
  );
  const ref = useCallback(
    (next: PlayerRef | null) => {
      setPlayer(next);
      if (!next) return;
      const listener = (e: { detail: { frame: number } }) => report(e.detail.frame);
      next.addEventListener("frameupdate", listener);
      return () => next.removeEventListener("frameupdate", listener);
    },
    [report],
  );
  return { ref, player, durationInFrames };
};
