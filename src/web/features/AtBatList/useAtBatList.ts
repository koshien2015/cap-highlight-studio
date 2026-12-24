import { useMemo, useState } from "react";
import { correctedGame } from "../../../core/display";
import { addScene, isSceneEmpty, removeScene } from "../../../core/scenes";
import type { AtBat, Project, Scene } from "../../../core/schema";
import { inningText } from "../../../core/text";

type Row = { atBat: AtBat; scene: Scene | undefined };

export const useAtBatList = (
  project: Project,
  onUpdate: (project: Project) => void,
  onSelect: (sceneId: string) => void,
) => {
  const [confirming, setConfirming] = useState<string | null>(null);
  const game = correctedGame(project);
  const groups = useMemo(() => {
    const result: { name: string; rows: Row[] }[] = [];
    for (const atBat of game?.atBats ?? []) {
      const name = inningText(atBat);
      if (result.at(-1)?.name !== name) result.push({ name, rows: [] });
      result
        .at(-1)
        ?.rows.push({ atBat, scene: project.scenes.find((s) => s.atBatId === atBat.id) });
    }
    return result;
  }, [game, project.scenes]);

  const remove = (atBatId: string) => {
    setConfirming(null);
    onUpdate(removeScene(project, atBatId));
  };
  const toggle = ({ atBat, scene }: Row) => {
    if (!scene) {
      const next = addScene(project, atBat.id);
      onUpdate(next);
      const added = next.scenes.find((s) => s.atBatId === atBat.id);
      if (added) onSelect(added.id);
    } else if (isSceneEmpty(scene)) remove(atBat.id);
    else setConfirming(atBat.id);
  };
  return { game, groups, confirming, toggle, remove, cancel: () => setConfirming(null) };
};
