import { rm } from "node:fs/promises";
import path from "node:path";
import type { Project, Source } from "../core/schema";
import { isSourceUsed } from "../core/scenes";
import { RejectedError } from "./errors";
import { createProxy, exists, isImage, probe, verifyProxy } from "./media";
import type { ProjectStore } from "./projects";

export type SourceStatus = {
  state: "missing" | "queued" | "running" | "ready" | "failed";
  progress: number;
  message: string | null;
};

const outputFps = ({ fps }: Pick<Source, "fps">) => (fps >= 45 ? 60 : 30);

/** 編集に使う動画の登録と、プレビュー用の動画の用意 */
export class SourceManager {
  private readonly jobs = new Map<string, SourceStatus & { abort: AbortController }>();
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly store: ProjectStore,
    private readonly options = { isPreparing: true },
  ) {}

  async add(slug: string, input: string): Promise<{ revision: string; project: Project }> {
    const info = await this.inspect(input);
    const saved = await this.store.update(slug, (project) => {
      if (project.sources.some((s) => s.path === info.path))
        throw new RejectedError("この動画は追加済みです");
      const used = project.sources.map((s) => Number(s.id.replace(/^v/, "")) || 0);
      const source: Source = { id: `v${Math.max(0, ...used) + 1}`, ...info };
      const fps = project.sources.length > 0 ? project.output.fps : outputFps(info);
      return {
        ...project,
        output: { ...project.output, fps },
        sources: [...project.sources, source],
      };
    });
    const added = saved.project.sources.at(-1);
    if (added) this.prepare(slug, added);
    return saved;
  }

  async relink(
    slug: string,
    id: string,
    input: string,
  ): Promise<{ revision: string; project: Project }> {
    const info = await this.inspect(input);
    const saved = await this.store.update(slug, (project) => {
      const current = project.sources.find((s) => s.id === id);
      if (!current) throw new RejectedError("動画が見つかりません");
      if (Math.abs(current.duration - info.duration) > 1)
        throw new RejectedError("長さの違う動画です。同じ動画を選んでください");
      return {
        ...project,
        sources: project.sources.map((s) => (s.id === id ? { id, ...info } : s)),
      };
    });
    await this.discard(slug, id);
    const source = saved.project.sources.find((s) => s.id === id);
    if (source) this.prepare(slug, source);
    return saved;
  }

  async remove(slug: string, id: string): Promise<{ revision: string; project: Project }> {
    const saved = await this.store.update(slug, (project) => {
      if (!project.sources.some((s) => s.id === id))
        throw new RejectedError("動画が見つかりません");
      if (isSourceUsed(project, id)) throw new RejectedError("使う範囲か投球があるので外せません");
      const sources = project.sources.filter((s) => s.id !== id);
      const isFirst = project.sources[0]?.id === id;
      const fps = isFirst && sources[0] ? outputFps(sources[0]) : project.output.fps;
      return { ...project, sources, output: { ...project.output, fps } };
    });
    await this.discard(slug, id);
    return saved;
  }

  async status(slug: string, id: string): Promise<SourceStatus> {
    const source = await this.find(slug, id);
    if (!source || !(await exists(source.path)))
      return { state: "missing", progress: 0, message: "動画が見つかりません" };
    const job = this.jobs.get(this.key(slug, id));
    if (job) return { state: job.state, progress: job.progress, message: job.message };
    if (await exists(this.proxyPath(slug, id)))
      return { state: "ready", progress: 1, message: null };
    // 前回の途中で終了したときなど
    this.prepare(slug, source);
    return { state: "queued", progress: 0, message: null };
  }

  async file(slug: string, id: string, variant: "proxy" | "original"): Promise<string | null> {
    const source = await this.find(slug, id);
    if (!source) return null;
    const file = variant === "proxy" ? this.proxyPath(slug, id) : source.path;
    return (await exists(file)) ? file : null;
  }

  /** ロゴの画像。画像でないファイルは渡さない */
  async logo(slug: string, side: string): Promise<string | null> {
    if (side !== "first" && side !== "last") return null;
    const { logo } = (await this.store.read(slug)).project.teams[side];
    return logo && isImage(logo) && (await exists(logo)) ? logo : null;
  }

  private async discard(slug: string, id: string): Promise<void> {
    this.jobs.get(this.key(slug, id))?.abort.abort();
    this.jobs.delete(this.key(slug, id));
    await rm(this.proxyPath(slug, id), { force: true, maxRetries: 5, retryDelay: 100 });
  }

  private key = (slug: string, id: string) => `${slug}/${id}`;
  private proxyPath = (slug: string, id: string) =>
    path.join(this.store.dir(slug), "proxy", `${id}.mp4`);

  private async find(slug: string, id: string): Promise<Source | undefined> {
    return (await this.store.read(slug)).project.sources.find((s) => s.id === id);
  }

  private async inspect(input: string): Promise<Omit<Source, "id">> {
    // エクスプローラーの「パスのコピー」は、前後に " が付く
    const file = input.trim().replace(/^"(.*)"$/, "$1");
    if (!path.isAbsolute(file) || !(await exists(file)))
      throw new RejectedError("動画が見つかりません");
    return probe(path.normalize(file)).catch(() => {
      throw new RejectedError("動画として読み込めません");
    });
  }

  /** 重い処理なので、1本ずつ順に作る */
  private prepare(slug: string, source: Source): void {
    if (!this.options.isPreparing) return;
    const key = this.key(slug, source.id);
    if (this.jobs.has(key)) return;
    const job = {
      state: "queued" as SourceStatus["state"],
      progress: 0,
      message: null as string | null,
      abort: new AbortController(),
    };
    this.jobs.set(key, job);
    const out = this.proxyPath(slug, source.id);
    this.queue = this.queue.then(async () => {
      if (job.abort.signal.aborted) return;
      job.state = "running";
      try {
        await createProxy(source, out, (ratio) => (job.progress = ratio), job.abort.signal);
        const { ok } = await verifyProxy(source.path, out);
        if (!ok) {
          await rm(out, { force: true });
          throw new Error("プレビュー用の動画の時刻が、元の動画と合いません");
        }
        job.abort.signal.throwIfAborted();
        this.jobs.delete(key);
      } catch (error) {
        // 同じ id で作り直すときに、古い動画の結果を残さない
        if (job.abort.signal.aborted)
          await rm(out, { force: true, maxRetries: 5, retryDelay: 100 });
        job.state = "failed";
        job.message = `プレビュー用の動画を作れません: ${error instanceof Error ? error.message.slice(0, 300) : ""}`;
      }
    });
  }
}
