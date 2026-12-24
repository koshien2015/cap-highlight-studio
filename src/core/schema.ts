import { z } from "zod";

const count = z.number().int().min(0);
const seconds = z.number().min(0);

export const halfSchema = z.enum(["top", "bottom"]);
export const basesSchema = z.tuple([z.boolean(), z.boolean(), z.boolean()]);
export const scoreSchema = z.object({ first: count, last: count });
export const baseStateSchema = z.object({
  outs: count.max(3),
  bases: basesSchema,
  score: scoreSchema,
});
export const callSchema = z.enum(["ball", "called", "swing", "foul", "balk", "inPlay"]);

export const importedPitchSchema = z.object({
  call: callSchema,
  type: z.number().int().nullable(),
  /** この投球で、暴投・捕逸・ボークによる進塁があった */
  advance: z.boolean(),
});

export const atBatSchema = z.object({
  /** 先攻か後攻-巡目-打順。例: first-1-3 */
  id: z.string().min(1),
  half: halfSchema,
  inning: z.number().int().min(1),
  turn: z.number().int().min(1),
  order: z.number().int().min(1),
  batterId: z.number().int(),
  pitcherId: z.number().int().nullable(),
  resultCode: z.number().int().nullable(),
  before: baseStateSchema,
  after: baseStateSchema,
  hasAdvance: z.boolean(),
  /** 打席の途中の進塁（暴投・捕逸・ボーク）の回数。前に取り込んだ編集にはない */
  advanceCount: z.number().int().min(0).optional(),
  importedPitches: z.array(importedPitchSchema),
});

export const gameSchema = z.object({
  gameId: z.string().min(1),
  fetchedAt: z.string(),
  title: z.string(),
  date: z.string(),
  players: z.record(z.string(), z.string()),
  /** 試合の順 */
  atBats: z.array(atBatSchema),
});

export const atBatCorrectionSchema = z.object({
  batterId: z.number().int().optional(),
  pitcherId: z.number().int().optional(),
  resultCode: z.number().int().optional(),
  after: z
    .object({
      outs: count.max(3).optional(),
      bases: basesSchema.optional(),
      score: scoreSchema.partial().optional(),
    })
    .optional(),
});

export const correctionsSchema = z.object({
  players: z.record(z.string(), z.string()),
  atBats: z.record(z.string(), atBatCorrectionSchema),
});

/** n は、その打席の何球目か（1始まり） */
export const overrideFromSchema = z.discriminatedUnion("at", [
  z.object({ at: z.literal("start") }),
  z.object({ at: z.enum(["pitch", "result"]), n: z.number().int().min(1) }),
]);

export const overrideSchema = z.discriminatedUnion("field", [
  z.object({
    from: overrideFromSchema,
    field: z.enum(["pitcherName", "batterName", "orderLabel", "pitchType", "status"]),
    value: z.string(),
  }),
  z.object({
    from: overrideFromSchema,
    field: z.enum(["outs", "scoreFirst", "scoreLast"]),
    value: count,
  }),
  z.object({ from: overrideFromSchema, field: z.literal("bases"), value: basesSchema }),
]);

export const clipSchema = z.object({
  sourceId: z.string(),
  in: seconds,
  out: seconds,
  /** 縦の動画で、映像の左右のどこを中央に映すか。0が左端、1が右端。なければ真ん中 */
  focus: z.number().min(0).max(1).optional(),
});

export const pitchSchema = z.object({
  sourceId: z.string().nullable(),
  time: seconds.nullable(),
  resultTime: seconds.nullable(),
  call: callSchema,
  type: z.number().int().nullable(),
});

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "色は #rrggbb で指定してください");

/** ニュースの1場面 */
export const sceneNewsSchema = z.object({
  /** 実況の原稿。動画には出ない */
  script: z.string(),
  /** 選手名の札 */
  tag: z.object({ who: z.enum(["pitcher", "batter"]), label: z.string() }).nullable(),
  /** 回、アウト、走者、得点を出す */
  situation: z.boolean(),
  /** 得点の帯の文字。null なら打席結果から決める */
  band: z.string().nullable(),
  /** 縦の動画の画面に出す短い説明。得点の帯が出るまで出す */
  caption: z.string().optional(),
});

/** あれば、ハイライトではなくニュースの見た目にする */
export const newsSchema = z.object({
  /** 例: 春季リーグ6週目 */
  round: z.string(),
  heading: z.string(),
  ranks: z.object({ first: z.string(), last: z.string() }),
  /** 対戦カードと、最終スコアを出す映像。なければ本編に重ねる */
  opening: clipSchema.nullable(),
  openingScript: z.string(),
  closing: clipSchema.nullable(),
  closingScript: z.string(),
  theme: z.object({ base: color, line: color, label: color, accent: color }),
});

export const sceneSchema = z.object({
  id: z.string().regex(/^[0-9A-Za-z_-]+$/),
  atBatId: z.string(),
  clips: z.array(clipSchema),
  pitches: z.array(pitchSchema),
  startCount: z.object({ ball: count.max(3), strike: count.max(2) }),
  overrides: z.array(overrideSchema),
  news: sceneNewsSchema.optional(),
});

export const sourceSchema = z.object({
  id: z.string().regex(/^[0-9A-Za-z_-]+$/),
  path: z.string().min(1),
  fps: z.number().positive(),
  duration: z.number().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const teamSchema = z.object({
  name: z.string(),
  shortName: z.string(),
  color,
  /** ロゴの画像の場所 */
  logo: z.string().optional(),
});

const fps = z.union([z.literal(30), z.literal(60)]);
const projectShape = z.object({
  schemaVersion: z.literal(1),
  title: z.string(),
  eventTitle: z.object({ main: z.string(), sub: z.string() }),
  output: z.union([
    z.object({ width: z.literal(1920), height: z.literal(1080), fps }),
    /** 縦（ショート動画）。ニュースの見た目だけで使える */
    z.object({ width: z.literal(1080), height: z.literal(1920), fps }),
  ]),
  teams: z.object({ first: teamSchema, last: teamSchema }),
  pitchTypeLabels: z.record(z.string(), z.string()),
  sources: z.array(sourceSchema),
  game: gameSchema.nullable(),
  corrections: correctionsSchema,
  scenes: z.array(sceneSchema),
  news: newsSchema.optional(),
});

export const projectSchema = projectShape.superRefine((project, ctx) => {
  const report = (path: (string | number)[], message: string) =>
    ctx.addIssue({ code: "custom", path, message });
  if (project.output.height > project.output.width && !project.news)
    report(["output"], "縦の動画は、ニュースの見た目（news）のときだけ使えます");
  const sourceIds = new Set(project.sources.map((s) => s.id));
  const atBatIds = new Set(project.game?.atBats.map((a) => a.id));

  const reportDuplicates = (key: "sources" | "scenes") => {
    const seen = new Set<string>();
    project[key].forEach(({ id }, i) => {
      if (seen.has(id)) report([key, i, "id"], `id が重複しています: ${id}`);
      seen.add(id);
    });
  };
  reportDuplicates("sources");
  reportDuplicates("scenes");

  const checkClip = (path: (string | number)[], clip: z.infer<typeof clipSchema>) => {
    if (!sourceIds.has(clip.sourceId)) report([...path, "sourceId"], "動画が見つかりません");
    if (clip.out <= clip.in) report([...path, "out"], "終了は開始より後にしてください");
  };
  for (const key of ["opening", "closing"] as const) {
    const clip = project.news?.[key];
    if (clip) checkClip(["news", key], clip);
  }

  project.scenes.forEach((scene, i) => {
    const at = ["scenes", i];
    if (!atBatIds.has(scene.atBatId)) report([...at, "atBatId"], "打席が見つかりません");
    scene.clips.forEach((clip, j) => checkClip([...at, "clips", j], clip));
    scene.pitches.forEach((pitch, j) => {
      const p = [...at, "pitches", j];
      if (pitch.sourceId !== null && !sourceIds.has(pitch.sourceId))
        report([...p, "sourceId"], "動画が見つかりません");
      if (pitch.time === null) return;
      if (pitch.sourceId === null) report([...p, "sourceId"], "投球の動画を指定してください");
      if (pitch.resultTime === null) report([...p, "resultTime"], "判定の時刻を指定してください");
      else if (pitch.resultTime < pitch.time)
        report([...p, "resultTime"], "判定は投球より後にしてください");
    });
    scene.overrides.forEach(({ from }, j) => {
      if (from.at !== "start" && from.n > scene.pitches.length)
        report([...at, "overrides", j, "from", "n"], "投球が見つかりません");
    });
  });
});

export type Half = z.infer<typeof halfSchema>;
export type Bases = z.infer<typeof basesSchema>;
export type Score = z.infer<typeof scoreSchema>;
export type BaseState = z.infer<typeof baseStateSchema>;
export type Call = z.infer<typeof callSchema>;
export type ImportedPitch = z.infer<typeof importedPitchSchema>;
export type AtBat = z.infer<typeof atBatSchema>;
export type Game = z.infer<typeof gameSchema>;
export type AtBatCorrection = z.infer<typeof atBatCorrectionSchema>;
export type Corrections = z.infer<typeof correctionsSchema>;
export type OverrideFrom = z.infer<typeof overrideFromSchema>;
export type Override = z.infer<typeof overrideSchema>;
export type Clip = z.infer<typeof clipSchema>;
export type Pitch = z.infer<typeof pitchSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type Team = z.infer<typeof teamSchema>;
export type SceneNews = z.infer<typeof sceneNewsSchema>;
export type News = z.infer<typeof newsSchema>;
export type Project = z.infer<typeof projectSchema>;

export type FieldError = { path: string; message: string };
export type ParseResult = { ok: true; project: Project } | { ok: false; errors: FieldError[] };

export const parseProject = (input: unknown): ParseResult => {
  const result = projectSchema.safeParse(input);
  if (result.success) return { ok: true, project: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
  };
};

export const createProject = (title: string): Project => ({
  schemaVersion: 1,
  title,
  eventTitle: { main: title, sub: "" },
  output: { width: 1920, height: 1080, fps: 30 },
  teams: {
    first: { name: "先攻", shortName: "先攻", color: "#a000ff" },
    last: { name: "後攻", shortName: "後攻", color: "#00a8ff" },
  },
  pitchTypeLabels: {},
  sources: [],
  game: null,
  corrections: { players: {}, atBats: {} },
  scenes: [],
});
