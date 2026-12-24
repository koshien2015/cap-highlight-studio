import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { correctedGame } from "../core/display";
import { RESULT_LABELS } from "../core/labels";
import type { AtBat, BaseState, Project, Source } from "../core/schema";
import { readingSeconds } from "../core/scenario";
import { buildTimeline, type FrameClip } from "../core/timeline";
import { draftNews } from "../server/draftNews";
import { RejectedError } from "../server/errors";
import { Exporter, type ExportStatus } from "../server/exporter";
import { importGame } from "../server/importGame";
import { listenApp } from "../server/listen";
import { probe } from "../server/media";
import { InvalidProjectError, ProjectNotFoundError, type ProjectStore } from "../server/projects";
import { SourceManager } from "../server/sources";
import { timestamp } from "../server/timestamp";
import { makeSheets, parseCrop, saveSheets } from "./sheet";

export type ClipDeps = {
  store: ProjectStore;
  print: (line: string) => void;
  fetchFn?: typeof fetch;
};

const USAGE = `使い方: yarn clip <コマンド>
  new <試合のURL> <動画>... [--title 名前]      編集を作り、試合と動画を登録する
  atbats <編集>                                打席を並べる
  scenario <編集>                              ニュースのシナリオの下書きを作り、読み原稿を並べる
  sheet <編集> <動画id> --from 秒 --to 秒 [--step 秒] [--columns 数] [--crop 左,上,幅,高さ]
                                               時刻入りの一覧画像を作る
  strip <編集> <動画id> <秒>... [--step 秒] [--columns 数] [--crop 左,上,幅,高さ]
                                               指定した時刻からの連続写真を、1行ずつ作る
  export <編集>                                動画を書き出す
  check <編集>                                 最後に書き出した動画の、結果の前後を画像にする`;

const CLIP_NAMES = { scene: "", opening: "冒頭", closing: "整列" };
const SHEET_WIDTH = 1960;
const MAX_FRAMES = 400;

const OPTIONS = {
  title: { type: "string" },
  from: { type: "string" },
  to: { type: "string" },
  step: { type: "string" },
  columns: { type: "string" },
  crop: { type: "string" },
} as const;
type Values = { [K in keyof typeof OPTIONS]?: string | undefined };

const toNumber = (text: string | undefined, name: string, fallback?: number): number => {
  if (text === undefined && fallback !== undefined) return fallback;
  const value = Number(text);
  if (text === undefined || text === "" || !Number.isFinite(value) || value < 0)
    throw new RejectedError(`${name} は0以上の数字で指定してください`);
  return value;
};

const findSource = (project: Project, id: string | undefined): Source => {
  const source = project.sources.find((s) => s.id === id);
  if (!source) throw new RejectedError(`動画が見つかりません: ${id ?? ""}`);
  return source;
};

const describeState = ({ outs, bases, score }: BaseState): string =>
  `${outs}死${bases.map((on, i) => (on ? i + 1 : "-")).join("")} ${score.first}-${score.last}`;

const describeAtBat = (atBat: AtBat, players: Record<string, string>): string => {
  const name = (id: number | null) => players[String(id)] || "不明";
  const { importedPitches: pitches, advanceCount } = atBat;
  return [
    atBat.id,
    `${atBat.inning}回${atBat.half === "top" ? "表" : "裏"}`,
    `${atBat.order}番`,
    `打者:${name(atBat.batterId)}`,
    `投手:${name(atBat.pitcherId)}`,
    RESULT_LABELS[atBat.resultCode ?? 0] ?? "結果なし",
    describeState(atBat.before),
    "→",
    describeState(atBat.after),
    ...(atBat.hasAdvance ? [`途中の進塁${advanceCount ?? "あり"}`] : []),
    ...(pitches.length > 0 ? [`投球:${pitches.map((p) => p.call).join(",")}`] : []),
  ].join(" ");
};

const createEdit = async (
  { store, print, fetchFn = fetch }: ClipDeps,
  [url, ...videos]: string[],
  { title }: Values,
) => {
  if (!url || videos.length === 0) throw new RejectedError("試合の URL と動画を指定してください");
  const files = videos.map((v) => path.resolve(v));
  for (const file of files)
    await stat(file).catch(() => {
      throw new RejectedError(`動画が見つかりません: ${path.basename(file)}`);
    });
  const { slug } = await store.create(title ?? "新しい編集");
  try {
    let { project } = await importGame(store, slug, url, fetchFn);
    // プレビュー用の動画は時間がかかるので、画面で開いたときに作る
    const sources = new SourceManager(store, { isPreparing: false });
    for (const file of files) ({ project } = await sources.add(slug, file));
    if (title === undefined)
      ({ project } = await store.update(slug, (p) => ({
        ...p,
        title: `${p.teams.first.name} vs ${p.teams.last.name}`,
      })));
    print(`編集: ${slug}`);
    print(`ファイル: ${path.join(store.dir(slug), "project.json")}`);
    print(`試合: ${project.game?.date} ${project.teams.first.name} vs ${project.teams.last.name}`);
    for (const s of project.sources)
      print(
        `動画: ${s.id} ${s.duration.toFixed(1)}秒 ${s.fps.toFixed(2)}fps ${path.basename(s.path)}`,
      );
  } catch (error) {
    await rm(store.dir(slug), { recursive: true, force: true });
    throw error;
  }
};

const printSheets = async (
  { store, print }: ClipDeps,
  slug: string,
  name: string,
  video: Parameters<typeof makeSheets>[0],
  rows: number[][],
  { crop }: Values,
) => {
  if (rows.flat().length > MAX_FRAMES)
    throw new RejectedError(
      `コマが多すぎます（${MAX_FRAMES}まで）。範囲を分けるか、--step を大きくしてください`,
    );
  const columns = Math.max(...rows.map((r) => r.length));
  const width = Math.min(480, Math.floor(SHEET_WIDTH / columns / 2) * 2);
  const sheets = await makeSheets(
    video,
    rows,
    crop === undefined ? { width } : { width, crop: parseCrop(crop) },
  );
  const base = path.join(store.dir(slug), "sheets", `${timestamp(new Date())}-${name}`);
  for (const file of await saveSheets(sheets, base)) print(`画像: ${file}`);
};

const overview = async (deps: ClipDeps, [slug = "", id]: string[], values: Values) => {
  const source = findSource((await deps.store.read(slug)).project, id);
  const from = toNumber(values.from, "--from", 0);
  const to = Math.min(toNumber(values.to, "--to", source.duration), source.duration);
  const step = toNumber(values.step, "--step", 4);
  const columns = Math.max(1, Math.round(toNumber(values.columns, "--columns", 7)));
  if (to <= from) throw new RejectedError("--to は --from より後にしてください");
  if (step === 0 || (to - from) / step > MAX_FRAMES)
    throw new RejectedError(
      `コマが多すぎます（${MAX_FRAMES}まで）。範囲を分けるか、--step を大きくしてください`,
    );
  const times = Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);
  const rows = Array.from({ length: Math.ceil(times.length / columns) }, (_, i) =>
    times.slice(i * columns, (i + 1) * columns),
  );
  await printSheets(deps, slug, `${source.id}-${from}-${Math.round(to)}`, source, rows, values);
};

const strips = async (deps: ClipDeps, [slug = "", id, ...starts]: string[], values: Values) => {
  const source = findSource((await deps.store.read(slug)).project, id);
  if (starts.length === 0) throw new RejectedError("秒を1つ以上指定してください");
  const step = toNumber(values.step, "--step", 0.25);
  const columns = Math.max(1, Math.round(toNumber(values.columns, "--columns", 10)));
  const rows = starts
    .map((text) => toNumber(text, "秒"))
    .map((start) => Array.from({ length: columns }, (_, i) => start + i * step));
  await printSheets(deps, slug, `${source.id}-strip-${starts[0]}`, source, rows, values);
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const exportVideo = async ({ store, print }: ClipDeps, [slug = ""]: string[]) => {
  await store.read(slug);
  const { origin, close } = await listenApp({ store });
  try {
    const exporter = new Exporter(store, origin);
    const started = await exporter.start(slug, {});
    if ("issues" in started) {
      const describe = (i: (typeof started.issues)[number]) =>
        `${i.sceneId === null ? "" : `${i.sceneId}: `}${i.message}`;
      throw new RejectedError(
        started.issues
          .filter((i) => i.level === "error")
          .map(describe)
          .join("\nerror "),
      );
    }
    let shown = 0;
    for (;;) {
      const job: ExportStatus | null = exporter.status(started.jobId);
      if (job?.state === "done") return print(`書き出しました: ${job.outPath}`);
      if (job?.state !== "running")
        throw new RejectedError(job?.message ?? "書き出しに失敗しました");
      const tenth = Math.floor(job.progress * 10) * 10;
      if (tenth > shown) print(`${tenth}%`);
      shown = Math.max(shown, tenth);
      await wait(200);
    }
  } finally {
    close();
  }
};

const checkVideo = async (deps: ClipDeps, [slug = ""]: string[]) => {
  const { store, print } = deps;
  const { project } = await store.read(slug);
  const out = path.join(store.dir(slug), "out");
  const names = await readdir(out).catch((): string[] => []);
  // 1シーンだけの書き出しは、名前の後ろにシーンの id が付く
  const latest = names
    .filter((n) => /^\d{8}-\d{6}\.mp4$/.test(n))
    .sort()
    .at(-1);
  if (!latest) throw new RejectedError("書き出した動画がありません");
  const file = path.join(out, latest);
  const [video, edited] = await Promise.all([
    stat(file),
    stat(path.join(store.dir(slug), "project.json")),
  ]);
  if (edited.mtimeMs > video.mtimeMs)
    print("warning 書き出した後に編集が変わっています。書き出し直してから確かめてください");

  const { fps } = project.output;
  const order = new Map(correctedGame(project)?.atBats.map((a) => [a.id, a]));
  const rows = buildTimeline(project).clips.map((clip, i) => {
    const scene = project.scenes.find((s) => s.id === clip.sceneId);
    const start = clip.from / fps;
    const length = clip.durationInFrames / fps;
    const clipIn = clip.trimBefore / fps;
    const atBat = order.get(scene?.atBatId ?? "");
    const result = atBat ? (RESULT_LABELS[atBat.resultCode ?? 0] ?? "") : "";
    print(
      `${i + 1}行目: ${CLIP_NAMES[clip.kind] || clip.sceneId} ${start.toFixed(1)}〜${(start + length).toFixed(1)}秒 ${result}`.trimEnd(),
    );
    const results = (scene?.pitches ?? [])
      .filter((p) => p.sourceId === clip.sourceId && p.resultTime !== null)
      .map((p) => (p.resultTime ?? 0) - clipIn)
      .filter((t) => t > 0 && t < length);
    return [
      Math.min(0.5, length / 2),
      ...results.flatMap((t) => [t - 0.15, t + 0.15]),
      length - 0.2,
    ].map((t) => start + Math.min(Math.max(t, 0), length - 1 / fps));
  });
  await printSheets(deps, slug, "check", await probe(file), rows, {});
};

const listAtBats = async ({ store, print }: ClipDeps, [slug = ""]: string[]) => {
  const { project } = await store.read(slug);
  const game = correctedGame(project);
  if (!game) throw new RejectedError("試合がまだ取り込まれていません");
  for (const atBat of game.atBats) print(describeAtBat(atBat, game.players));
};

/** 下書きを作り、実況を読む順に、できあがりの動画での時刻と原稿を並べる */
const writeScenario = async ({ store, print }: ClipDeps, [slug = ""]: string[]) => {
  const { project } = await draftNews(store, slug);
  const { news, scenes, output } = project;
  if (!news) return;
  const { clips } = buildTimeline(project);
  const show = (name: string, script: string, isPart: (clip: FrameClip) => boolean) => {
    const own = clips.filter(isPart);
    const [first, last] = [own[0], own.at(-1)];
    const time =
      first && last
        ? `${(first.from / output.fps).toFixed(1)}〜${((last.from + last.durationInFrames) / output.fps).toFixed(1)}秒`
        : "カット前";
    print(`${name} ${time} 原稿 約${Math.round(readingSeconds(script))}秒`);
    print(`  ${script}`);
  };
  print(`見出し: ${news.heading}`);
  show("冒頭", news.openingScript, (c) => c.kind === "opening");
  for (const { id, news: caption } of scenes)
    show(id, caption?.script ?? "", (c) => c.kind === "scene" && c.sceneId === id);
  show("整列", news.closingScript, (c) => c.kind === "closing");
};

const COMMANDS = {
  new: createEdit,
  atbats: listAtBats,
  scenario: writeScenario,
  sheet: overview,
  strip: strips,
  export: exportVideo,
  check: checkVideo,
} satisfies Record<string, (deps: ClipDeps, args: string[], values: Values) => Promise<void>>;

const describeError = (error: unknown): string => {
  if (error instanceof ProjectNotFoundError) return "編集が見つかりません";
  if (error instanceof InvalidProjectError)
    return `${error.message}\n${error.errors.map((e) => `error ${e.path}: ${e.message}`).join("\n")}`;
  return error instanceof Error ? error.message : String(error);
};

/** 終了コードを返す */
export const runClip = async (argv: string[], deps: ClipDeps): Promise<number> => {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      options: OPTIONS,
      allowPositionals: true,
    });
    const [name = "", ...args] = positionals;
    if (!Object.hasOwn(COMMANDS, name)) throw new RejectedError(USAGE);
    await COMMANDS[name as keyof typeof COMMANDS](deps, args, values);
    return 0;
  } catch (error) {
    deps.print(`error ${describeError(error)}`);
    return 1;
  }
};
