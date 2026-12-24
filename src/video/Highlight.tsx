import { Video } from "@remotion/media";
import { useMemo } from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { correctedGame, displayAt } from "../core/display";
import { DEFAULT_PITCH_TYPE_LABELS, RESULT_LABELS } from "../core/labels";
import type { Project } from "../core/schema";
import { buildTimeline, type FrameClip } from "../core/timeline";
import { EventTitle } from "./EventTitle";
import { useFontsReady } from "./fonts";
import { mediaUrl, selectScenes, type HighlightProps } from "./props";
import { ScoreBox } from "./ScoreBox";

const Score = ({ project, clip }: { project: Project; clip: FrameClip }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <ScoreBox
      display={displayAt(project, clip.sceneId, clip.clipIndex, (clip.trimBefore + frame) / fps)}
      teams={project.teams}
    />
  );
};

const textOf = (project: Project): string =>
  [
    "0123456789-回表ウラPBSO",
    project.eventTitle.main,
    project.eventTitle.sub,
    project.teams.first.shortName,
    project.teams.last.shortName,
    ...Object.values(correctedGame(project)?.players ?? {}),
    ...Object.values({ ...DEFAULT_PITCH_TYPE_LABELS, ...project.pitchTypeLabels }),
    ...Object.values(RESULT_LABELS),
    ...project.scenes.flatMap((s) => s.overrides.map((o) => String(o.value))),
  ].join("");

export const Highlight = ({ project: whole, mediaBaseUrl, variant, sceneId }: HighlightProps) => {
  const project = useMemo(() => selectScenes(whole, sceneId), [whole, sceneId]);
  const { clips } = useMemo(() => buildTimeline(project), [project]);
  useFontsReady(useMemo(() => textOf(project), [project]));
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      {clips.map((clip) => (
        <Sequence
          key={`${clip.sceneId}-${clip.clipIndex}`}
          from={clip.from}
          durationInFrames={clip.durationInFrames}
        >
          <Video
            src={mediaUrl(mediaBaseUrl, clip.sourceId, variant)}
            trimBefore={clip.trimBefore}
            objectFit="contain"
            style={{ width: "100%", height: "100%" }}
          />
          <Score project={project} clip={clip} />
        </Sequence>
      ))}
      <EventTitle {...project.eventTitle} />
    </AbsoluteFill>
  );
};
