import type { Project } from "../core/schema";

export const COMPOSITION_ID = "Highlight";

/** Remotion の inputProps は index signature が要るので、interface ではなく type にする */
export type HighlightProps = {
  project: Project;
  mediaBaseUrl: string;
  variant: "proxy" | "original";
  /** 指定すると、そのシーンだけにする */
  sceneId?: string;
};

export const mediaUrl = (baseUrl: string, sourceId: string, variant: HighlightProps["variant"]) =>
  `${baseUrl}/${variant}/${sourceId}`;

export const logoUrl = (baseUrl: string, side: "first" | "last") => `${baseUrl}/logo/${side}`;

export const selectScenes = (project: Project, sceneId?: string): Project =>
  sceneId === undefined
    ? project
    : {
        ...project,
        scenes: project.scenes.filter((s) => s.id === sceneId),
        ...(project.news ? { news: { ...project.news, opening: null, closing: null } } : {}),
      };
