import { useCallback, useState } from "react";
import type { Project, Scene } from "../../../core/schema";
import type { Position } from "../../../core/timeline";
import { useClient } from "../../api/ClientContext";
import { useProjectEditor } from "../../hooks/useProjectEditor";

export type Tab = "setup" | "scenario" | "edit" | "settings" | "export";
export type View = "cut" | "scene" | "whole";

const samePosition = (a: Position | null, b: Position) =>
  a?.sourceId === b.sourceId && a.time === b.time;

export const useEditorPage = (slug: string) => {
  const client = useClient();
  const editor = useProjectEditor(slug);
  const { project, update, runOnServer } = editor;
  const [chosenTab, setTab] = useState<Tab | null>(null);
  const [view, setView] = useState<View>("cut");
  const [chosenSceneId, setSceneId] = useState<string | null>(null);
  const [selectedPitch, setSelectedPitch] = useState<number | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [seek, setSeek] = useState<Position | null>(null);

  const scene = project?.scenes.find((s) => s.id === chosenSceneId) ?? null;
  const isReady = Boolean(project?.game && project.sources.length > 0);
  const tab = chosenTab ?? (isReady ? "edit" : "setup");

  const goTo = useCallback((next: Position) => {
    setView("cut");
    setPosition(next);
    setSeek({ ...next });
  }, []);
  const selectScene = useCallback(
    (id: string) => {
      setSceneId(id);
      setSelectedPitch(null);
      setTab("edit");
      // まだ範囲がないシーンは、続きを探しやすいよう今の場所のままにする
      const clip = project?.scenes.find((s) => s.id === id)?.clips[0];
      if (!clip) return;
      const head = { sourceId: clip.sourceId, time: clip.in };
      setPosition(head);
      setSeek(head);
    },
    [project],
  );
  const updateScene = useCallback(
    (fn: (scene: Scene) => Scene) =>
      update((p) => {
        const scenes = p.scenes.map((s) => (s.id === chosenSceneId ? fn(s) : s));
        return scenes.every((s, i) => s === p.scenes[i]) ? p : { ...p, scenes };
      }),
    [update, chosenSceneId],
  );
  const replaceProject = useCallback((next: Project) => update(() => next), [update]);
  const onPosition = useCallback(
    (next: Position) => setPosition((current) => (samePosition(current, next) ? current : next)),
    [],
  );
  const onPlayed = useCallback(
    (sceneId: string, next: Position) => {
      setSceneId(sceneId);
      onPosition(next);
    },
    [onPosition],
  );
  const changeView = (next: View) => {
    // できあがりで止めた場所から、カットを続けられるようにする
    if (next === "cut" && position) setSeek({ ...position });
    setView(next);
  };

  return {
    ...editor,
    tab,
    setTab,
    view,
    changeView,
    scene,
    selectScene,
    selectedPitch,
    setSelectedPitch,
    position: position ?? {
      sourceId: scene?.clips[0]?.sourceId ?? project?.sources[0]?.id ?? "",
      time: 0,
    },
    seek,
    goTo,
    onPosition,
    onPlayed,
    updateScene,
    replaceProject,
    importGame: (url: string) => runOnServer(() => client.importGame(slug, url)),
    draftScenario: () => runOnServer(() => client.draftScenario(slug)),
    addSource: (path: string) => runOnServer(() => client.addSource(slug, path)),
    removeSource: (id: string) => runOnServer(() => client.removeSource(slug, id)),
    relinkSource: (id: string, path: string) =>
      runOnServer(() => client.relinkSource(slug, id, path)),
  };
};
