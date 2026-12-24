import { correctedGame } from "../../../core/display";
import { RESULT_LABELS } from "../../../core/labels";
import { sceneNews } from "../../../core/newsDefaults";
import { omit } from "../../../core/omit";
import { readingSeconds } from "../../../core/scenario";
import type { News, Project, SceneNews } from "../../../core/schema";
import { isPortrait, setPortrait } from "../../../core/shorts";
import type { Position } from "../../../core/timeline";
import { useAction } from "../../hooks/useAction";

export type ScenarioEditorProps = {
  project: Project;
  /** カットの画面で最後に見ていた位置 */
  position: Position;
  onUpdate: (fn: (project: Project) => Project) => void;
  onDraft: () => Promise<unknown>;
  onSelectScene: (sceneId: string) => void;
};
export type End = "opening" | "closing";

const END_SEC = 5;
const round = (time: number) => Math.round(time * 100) / 100;

export const useScenarioEditor = ({
  project,
  position,
  onUpdate,
  onDraft,
}: ScenarioEditorProps) => {
  const action = useAction();
  const game = correctedGame(project);

  const updateNews = (patch: Partial<News>) =>
    onUpdate((p) => (p.news ? { ...p, news: { ...p.news, ...patch } } : p));
  const updateScene = (id: string, patch: Partial<SceneNews>) =>
    onUpdate((p) => ({
      ...p,
      scenes: p.scenes.map((s) =>
        s.id === id ? { ...s, news: { ...(s.news ?? sceneNews()), ...patch } } : s,
      ),
    }));

  const scenes = project.scenes.map((scene) => {
    const a = game?.atBats.find((x) => x.id === scene.atBatId);
    const news = scene.news ?? sceneNews();
    const seconds = scene.clips.reduce((sum, c) => sum + c.out - c.in, 0);
    const reading = readingSeconds(news.script);
    return {
      id: scene.id,
      news,
      focus: scene.clips[0]?.focus ?? 0.5,
      hasClips: scene.clips.length > 0,
      seconds,
      reading,
      isTooLong: seconds > 0 && reading > seconds,
      title: a
        ? [
            `${a.inning}回${a.half === "top" ? "表" : "裏"}`,
            game?.players[String(a.batterId)] ?? "",
            RESULT_LABELS[a.resultCode ?? 0] ?? "",
            `${a.after.score.first}-${a.after.score.last}`,
          ].join(" ")
        : scene.id,
    };
  });

  return {
    hasGame: game !== null,
    scenes,
    action,
    draft: () => void action.run(onDraft),
    updateNews,
    updateScene,
    changeTagLabel: (id: string, label: string) => {
      const tag = project.scenes.find((s) => s.id === id)?.news?.tag;
      if (tag) updateScene(id, { tag: { ...tag, label } });
    },
    startEnd: (end: End) => {
      const start = round(position.time);
      const { sourceId } = position;
      const duration = project.sources.find((s) => s.id === sourceId)?.duration ?? Infinity;
      const out = Math.min(start + END_SEC, duration);
      if (out > start) updateNews({ [end]: { sourceId, in: start, out: round(out) } });
    },
    /** 数字でないものと、開始と終了が逆になるものは受け付けない */
    changeEnd: (end: End, edge: "in" | "out", text: string): boolean => {
      const clip = project.news?.[end];
      const value = Number(text);
      if (!clip || text.trim() === "" || !Number.isFinite(value) || value < 0) return false;
      const next = { ...clip, [edge]: value };
      if (next.out <= next.in) return false;
      updateNews({ [end]: next });
      return true;
    },
    isPortrait: isPortrait(project),
    setPortrait: (isTall: boolean) => onUpdate((p) => setPortrait(p, isTall)),
    setSceneFocus: (id: string, focus: number) =>
      onUpdate((p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === id ? { ...s, clips: s.clips.map((c) => ({ ...c, focus })) } : s,
        ),
      })),
    /** 縦はニュースの見た目だけなので、横に戻す */
    stop: () => onUpdate((p) => omit(setPortrait(p, false), "news")),
  };
};
