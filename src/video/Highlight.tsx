import { Video } from "@remotion/media";
import { useMemo } from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { correctedGame, displayAt } from "../core/display";
import { newsAt } from "../core/news";
import { DEFAULT_PITCH_TYPE_LABELS, RESULT_LABELS } from "../core/labels";
import type { Project } from "../core/schema";
import { buildTimeline, type FrameClip, type Timeline } from "../core/timeline";
import { EventTitle } from "./EventTitle";
import { useFontsReady } from "./fonts";
import { NewsOverlay } from "./news/NewsOverlay";
import { logoUrl, mediaUrl, selectScenes, type HighlightProps } from "./props";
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

const News = ({ project, timeline, mediaBaseUrl, isWhole }: NewsProps) => (
  <NewsOverlay
    project={project}
    display={newsAt(project, timeline, useCurrentFrame(), isWhole)}
    logoUrl={(side) => logoUrl(mediaBaseUrl, side)}
  />
);
type NewsProps = {
  project: Project;
  timeline: Timeline;
  mediaBaseUrl: string;
  isWhole: boolean;
};

/** 原稿は動画に出ないので含めない */
const newsText = ({ news, scenes }: Project): string[] =>
  news
    ? [
        "先発位回表裏オモテウラアウト押し出し四球死球タイムリーホームランバッテリーエラーゴロフライx",
        news.round,
        news.heading,
        news.ranks.first,
        news.ranks.last,
        ...scenes.flatMap((s) => [s.news?.tag?.label ?? "", s.news?.band ?? ""]),
      ]
    : [];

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
    ...newsText(project),
    ...project.scenes.flatMap((s) => s.overrides.map((o) => String(o.value))),
  ].join("");

export const Highlight = ({ project: whole, mediaBaseUrl, variant, sceneId }: HighlightProps) => {
  const project = useMemo(() => selectScenes(whole, sceneId), [whole, sceneId]);
  const timeline = useMemo(() => buildTimeline(project), [project]);
  useFontsReady(useMemo(() => textOf(project), [project]));
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      {timeline.clips.map((clip) => (
        <Sequence
          key={`${clip.kind}-${clip.sceneId}-${clip.clipIndex}`}
          from={clip.from}
          durationInFrames={clip.durationInFrames}
        >
          <Video
            src={mediaUrl(mediaBaseUrl, clip.sourceId, variant)}
            trimBefore={clip.trimBefore}
            objectFit="contain"
            style={{ width: "100%", height: "100%" }}
          />
          {!project.news && <Score project={project} clip={clip} />}
        </Sequence>
      ))}
      {project.news ? (
        <News
          project={project}
          timeline={timeline}
          mediaBaseUrl={mediaBaseUrl}
          isWhole={sceneId === undefined}
        />
      ) : (
        <EventTitle {...project.eventTitle} />
      )}
    </AbsoluteFill>
  );
};
