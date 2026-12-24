import type { News, SceneNews } from "./schema";

/** 色は大会ごとに変えられる */
export const DEFAULT_THEME: News["theme"] = {
  base: "#0f0b50",
  line: "#8c8a2a",
  label: "#ffff28",
  accent: "#fa0a14",
};

export const newsSettings = (): News => ({
  round: "",
  heading: "",
  ranks: { first: "", last: "" },
  opening: null,
  openingScript: "",
  closing: null,
  closingScript: "",
  theme: DEFAULT_THEME,
});

export const sceneNews = (patch: Partial<SceneNews> = {}): SceneNews => ({
  script: "",
  tag: null,
  situation: false,
  band: null,
  ...patch,
});
