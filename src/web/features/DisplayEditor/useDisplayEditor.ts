import { useState } from "react";
import { correctedGame, displayAtPosition } from "../../../core/display";
import {
  fixGame,
  fixScene,
  isFixed,
  isOverAt,
  resetField,
  type Field,
  type GameFix,
  type SceneFix,
} from "../../../core/fix";
import type { Bases, Project, Scene } from "../../../core/schema";
import type { Position } from "../../../core/timeline";

export type DisplayEditorProps = {
  project: Project;
  scene: Scene;
  position: Position;
  onUpdate: (fn: (project: Project) => Project) => void;
};

export const useDisplayEditor = ({ project, scene, position, onUpdate }: DisplayEditorProps) => {
  const [scope, setScope] = useState<"game" | "scene">("game");
  const display = displayAtPosition(project, scene.id, position);
  const game = correctedGame(project);
  const atBat = game?.atBats.find((a) => a.id === scene.atBatId);
  const isOver = isOverAt(project, scene, position);

  const canFixGame = (field: Field): boolean => {
    if (display.overridden.includes(field)) return false;
    if (field === "batterName") return true;
    if (field === "pitcherName") return atBat?.pitcherId != null;
    // 打席の途中の値は、scoresheet にない
    return isOver && field !== "orderLabel" && field !== "pitchType";
  };
  const isGame = (field: Field) => scope === "game" && canFixGame(field);
  const applyGame = (fix: GameFix) => onUpdate((p) => fixGame(p, scene.id, fix));
  const applyScene = (fix: SceneFix) => onUpdate((p) => fixScene(p, scene.id, position, fix));

  return {
    scope,
    setScope,
    display,
    atBat,
    players: Object.entries(game?.players ?? {}),
    isGame,
    isFixed: (field: Field) => isFixed(project, scene.id, position, field),
    reset: (field: Field) => onUpdate((p) => resetField(p, scene.id, position, field)),
    setName: (field: "pitcherName" | "batterName", value: string) =>
      isGame(field) ? applyGame({ field, value }) : applyScene({ field, value }),
    setPlayer: (field: "pitcherId" | "batterId", value: number) => applyGame({ field, value }),
    setResult: (value: number) => applyGame({ field: "resultCode", value }),
    setText: (field: "orderLabel" | "pitchType" | "status", value: string) =>
      applyScene({ field, value }),
    setNumber: (field: "outs" | "scoreFirst" | "scoreLast", text: string): boolean => {
      if (!/^\d+$/.test(text)) return false;
      const fix = { field, value: Number(text) };
      if (isGame(field)) applyGame(fix);
      else applyScene(fix);
      return true;
    },
    toggleBase: (index: number) => {
      const value = display.bases.map((on, i) => (i === index ? !on : on)) as Bases;
      if (isGame("bases")) applyGame({ field: "bases", value });
      else applyScene({ field: "bases", value });
    },
  };
};
