import { displayAt, type ScoreDisplay } from "./display";
import { newsAt, type FinalResult, type ScoreBand } from "./news";
import type { Project } from "./schema";
import type { Timeline } from "./timeline";

export const LANDSCAPE = { width: 1920, height: 1080 } as const;
export const PORTRAIT = { width: 1080, height: 1920 } as const;

export type ShortsDisplay = {
  /** 回、アウト、走者。最終スコアだけを出すところでは null */
  now: Pick<ScoreDisplay, "inning" | "half" | "outs" | "bases"> | null;
  first: string;
  last: string;
  caption: string;
  band: ScoreBand | null;
  final: FinalResult | null;
};

export const isPortrait = ({ output }: Pick<Project, "output">): boolean =>
  output.height > output.width;

export const setPortrait = (project: Project, isTall: boolean): Project => ({
  ...project,
  output: { ...(isTall ? PORTRAIT : LANDSCAPE), fps: project.output.fps },
});

/** 縦の画面は狭いので、読点か空白で行を分けて大きく出す */
export const headingLines = (heading: string): string[] => heading.split(/[、\s]+/).filter(Boolean);

/** そのコマで出す、縦の動画の部品 */
export const shortsAt = (
  project: Project,
  timeline: Timeline,
  frame: number,
  isWhole: boolean,
): ShortsDisplay => {
  const { band, final } = newsAt(project, timeline, frame, isWhole);
  const clip = timeline.clips.findLast((c) => c.from <= frame);
  if (final) return { now: null, first: final.first, last: final.last, caption: "", band, final };
  if (clip?.kind !== "scene")
    return { now: null, first: "", last: "", caption: "", band: null, final: null };

  const time = (clip.trimBefore + frame - clip.from) / project.output.fps;
  const now = displayAt(project, clip.sceneId, clip.clipIndex, time);
  const caption = project.scenes.find((s) => s.id === clip.sceneId)?.news?.caption ?? "";
  return {
    now,
    first: band?.first ?? String(now.scoreFirst),
    last: band?.last ?? String(now.scoreLast),
    caption: band ? "" : caption,
    band,
    final: null,
  };
};
