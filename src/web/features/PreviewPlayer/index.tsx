import { Player } from "@remotion/player";
import { useMemo } from "react";
import type { Project } from "../../../core/schema";
import { isPortrait } from "../../../core/shorts";
import type { Position } from "../../../core/timeline";
import { Highlight } from "../../../video/Highlight";
import type { HighlightProps } from "../../../video/props";
import { useShortcuts } from "../../hooks/useShortcuts";
import styles from "./index.module.css";
import { usePreviewPlayer } from "./usePreviewPlayer";

type Props = {
  slug: string;
  project: Project;
  sceneId?: string | undefined;
  onPosition: (sceneId: string, position: Position) => void;
  onUndo: () => void;
  onRedo: () => void;
};

export const PreviewPlayer = ({ slug, project, sceneId, onPosition, onUndo, onRedo }: Props) => {
  const { ref, player, durationInFrames } = usePreviewPlayer(project, sceneId, onPosition);
  useShortcuts({ onUndo, onRedo, keys: { " ": () => player?.toggle() } });
  const inputProps = useMemo(
    (): HighlightProps => ({
      project,
      mediaBaseUrl: `${window.location.origin}/media/${slug}`,
      variant: "proxy",
      ...(sceneId === undefined ? {} : { sceneId }),
    }),
    [project, slug, sceneId],
  );
  if (durationInFrames === 0)
    return <p className={styles.empty}>使う範囲を決めると、ここで確かめられます</p>;
  return (
    <Player
      ref={ref}
      component={Highlight}
      inputProps={inputProps}
      durationInFrames={durationInFrames}
      fps={project.output.fps}
      compositionWidth={project.output.width}
      compositionHeight={project.output.height}
      controls
      acknowledgeRemotionLicense
      style={isPortrait(project) ? { height: "75vh", margin: "0 auto" } : { width: "100%" }}
    />
  );
};
