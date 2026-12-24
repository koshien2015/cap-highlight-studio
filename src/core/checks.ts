import type { Project } from "./schema";
import { resultOf, sortPitches } from "./timeline";

export type IssueCode =
  | "no-scenes"
  | "no-clips"
  | "no-pitches"
  | "last-pitch-no-time"
  | "result-not-shown"
  | "clip-overlap"
  | "advance-unresolved"
  | "source-missing";

export type Issue = {
  level: "error" | "warning";
  sceneId: string | null;
  code: IssueCode;
  message: string;
};

/** 書き出し前の確認。動画の有無（source-missing）はサーバーが足す */
export const findIssues = (project: Project): Issue[] => {
  if (project.scenes.length === 0)
    return [
      { level: "error", sceneId: null, code: "no-scenes", message: "使う打席を選んでください" },
    ];

  const issues: Issue[] = [];
  const earlier: { sourceId: string; in: number; out: number }[] = [];

  for (const scene of project.scenes) {
    const add = (level: Issue["level"], code: IssueCode, message: string) =>
      issues.push({ level, sceneId: scene.id, code, message });
    const atBat = project.game?.atBats.find((a) => a.id === scene.atBatId);

    if (scene.clips.length === 0) add("error", "no-clips", "使う範囲がありません");

    const last = sortPitches(scene.pitches, project.sources).at(-1);
    const result = last ? resultOf(last) : null;
    if (!last) add("warning", "no-pitches", "投球がないので、打席結果は表示されません");
    else if (!result) add("error", "last-pitch-no-time", "最後の球の時刻がありません");
    else if (
      scene.clips.length > 0 &&
      !scene.clips.some((c) => c.sourceId === result.sourceId && result.time < c.out)
    )
      add("warning", "result-not-shown", "打席結果が出る前に範囲が終わっています");

    const overlaps = scene.clips.map((clip) => {
      const hit = earlier.some(
        (e) => e.sourceId === clip.sourceId && clip.in < e.out && e.in < clip.out,
      );
      earlier.push(clip);
      return hit;
    });
    if (overlaps.some(Boolean)) add("warning", "clip-overlap", "同じ場面が2回使われています");

    const hasRunnerFix = scene.overrides.some((o) =>
      ["bases", "scoreFirst", "scoreLast"].includes(o.field),
    );
    if (atBat?.hasAdvance && !hasRunnerFix)
      add("warning", "advance-unresolved", "打席の途中の進塁（暴投など）が未入力です");
  }
  return issues;
};
