import { useEffect, useRef, useState } from "react";
import { addClip, addPitch, updatePitch } from "../../../core/edit";
import type { Call, Project, Scene } from "../../../core/schema";
import type { Position } from "../../../core/timeline";
import { useSourceStatuses } from "../../hooks/useSourceStatuses";
import { useShortcuts } from "../../hooks/useShortcuts";

export type ClipEditorProps = {
  slug: string;
  project: Project;
  scene: Scene;
  selectedPitch: number | null;
  /** 他の部品からの移動の指示。同じ場所でも、新しいオブジェクトなら移る */
  seek: Position | null;
  onSelectPitch: (index: number | null) => void;
  onUpdateScene: (fn: (scene: Scene) => Scene) => void;
  onPosition: (position: Position) => void;
  onUndo: () => void;
  onRedo: () => void;
};

const firstSource = (scene: Scene, project: Project) =>
  scene.clips[0]?.sourceId ?? project.sources[0]?.id ?? "";

export const useClipEditor = (props: ClipEditorProps) => {
  const { project, scene, selectedPitch, seek, onSelectPitch, onUpdateScene, onPosition } = props;
  const video = useRef<HTMLVideoElement>(null);
  const [sourceId, setSourceId] = useState(() => seek?.sourceId ?? firstSource(scene, project));
  const [time, setTime] = useState(0);
  const [inPoint, setInPoint] = useState<Position | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // 前のシーンで打った開始は、別の打席の範囲にしない
  const [sceneId, setSceneId] = useState(scene.id);
  if (scene.id !== sceneId) {
    setSceneId(scene.id);
    setInPoint(null);
    setMessage(null);
  }
  const pendingSeek = useRef<number | null>(null);
  const source = project.sources.find((s) => s.id === sourceId);
  const { sources } = project;

  const report = (next: number) => {
    setTime(next);
    onPosition({ sourceId, time: next });
  };
  const moveTo = (next: number) => {
    if (!video.current) return;
    const clamped = Math.min(Math.max(0, next), source?.duration ?? Infinity);
    video.current.currentTime = clamped;
    report(clamped);
  };
  const now = () => video.current?.currentTime ?? 0;

  // 指示された場所へ移る。別の動画なら、読み込みを待ってから移る
  const [handledSeek, setHandledSeek] = useState<Position | null>(null);
  if (seek && seek !== handledSeek) {
    setHandledSeek(seek);
    setSourceId(seek.sourceId);
    setTime(seek.time);
  }
  useEffect(() => {
    if (!seek || !video.current) return;
    pendingSeek.current = seek.time;
    video.current.currentTime = seek.time;
  }, [seek]);
  const onLoaded = () => {
    if (video.current) video.current.currentTime = pendingSeek.current ?? time;
    pendingSeek.current = null;
  };

  // 再生中は、毎コマ時刻を伝える
  const reportRef = useRef(report);
  useEffect(() => {
    reportRef.current = report;
  });
  const [isPlaying, setIsPlaying] = useState(false);
  useEffect(() => {
    if (!isPlaying) return;
    let handle = 0;
    const tick = () => {
      if (video.current) reportRef.current(video.current.currentTime);
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [isPlaying]);

  const togglePlay = () => {
    const element = video.current;
    if (!element) return;
    if (element.paused)
      void element
        .play()
        .catch(() => setMessage("再生できません。プレビューの準備ができているか確かめてください"));
    else element.pause();
  };
  const markIn = () => {
    setMessage(null);
    setInPoint({ sourceId, time: now() });
  };
  const markOut = () => {
    if (!inPoint || inPoint.sourceId !== sourceId)
      return setMessage("先に I で範囲の開始を決めてください");
    const clip = { sourceId, in: inPoint.time, out: now() };
    if (clip.out <= clip.in) return setMessage("終了は開始より後にしてください");
    setMessage(null);
    setInPoint(null);
    onUpdateScene((s) => addClip(s, clip, sources));
  };
  const markPitch = () => {
    const at = { sourceId, time: now() };
    setMessage(null);
    const next = addPitch(scene, at, sources, selectedPitch);
    onUpdateScene((s) => addPitch(s, at, sources, selectedPitch));
    onSelectPitch(next.pitches.findIndex((p) => p.sourceId === at.sourceId && p.time === at.time));
  };
  const setCall = (call: Call) => {
    if (selectedPitch === null || !scene.pitches[selectedPitch])
      return setMessage("先に P で投球を打ってください");
    onUpdateScene((s) => updatePitch(s, selectedPitch, { call }, sources));
  };
  const step = (seconds: number) => {
    video.current?.pause();
    moveTo(now() + seconds);
  };
  const frame = 1 / (source?.fps ?? 30);

  useShortcuts({
    onUndo: props.onUndo,
    onRedo: props.onRedo,
    keys: {
      " ": togglePlay,
      ",": () => step(-frame),
      ".": () => step(frame),
      ArrowLeft: () => step(-1),
      ArrowRight: () => step(1),
      i: markIn,
      o: markOut,
      p: markPitch,
      b: () => setCall("ball"),
      c: () => setCall("called"),
      s: () => setCall("swing"),
      f: () => setCall("foul"),
      h: () => setCall("inPlay"),
    },
  });

  // 用意ができる前の video は失敗したままになるので、できたら作り直す
  const status = useSourceStatuses(props.slug, sources)[sourceId];
  const isWaiting = status !== undefined && status.state !== "ready";

  return {
    status,
    isWaiting,
    video,
    source,
    sourceId,
    time,
    inPoint,
    message,
    isPlaying,
    position: { sourceId, time },
    selectSource: (id: string) => {
      pendingSeek.current = null;
      setSourceId(id);
      setTime(0);
      onPosition({ sourceId: id, time: 0 });
    },
    onLoaded,
    setIsPlaying,
    onSeeked: () => {
      pendingSeek.current = null;
      report(now());
    },
    moveTo,
    togglePlay,
    markIn,
    markOut,
    markPitch,
  };
};
