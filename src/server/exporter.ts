import { access, mkdir, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer";
import { findIssues, type Issue } from "../core/checks";
import type { Project } from "../core/schema";
import { COMPOSITION_ID, selectScenes, type HighlightProps } from "../video/props";
import { RejectedError } from "./errors";
import { exists, isImage } from "./media";
import type { ProjectStore } from "./projects";
import { timestamp } from "./timestamp";

export type ExportStatus = {
  state: "running" | "done" | "failed" | "cancelled";
  progress: number;
  outPath: string | null;
  message: string | null;
};

export class BusyError extends Error {
  override name = "BusyError";
}

const ENTRY = path.resolve(import.meta.dirname, "../video/index.ts");
let bundled: Promise<string> | null = null;
/** 起動中は使い回す。失敗したときは、次の書き出しで作り直す */
const bundleVideo = (): Promise<string> => {
  bundled ??= bundle({ entryPoint: ENTRY }).catch((error: unknown) => {
    bundled = null;
    throw error;
  });
  return bundled;
};

export class Exporter {
  private readonly jobs = new Map<string, ExportStatus & { cancel: () => void }>();

  constructor(
    private readonly store: ProjectStore,
    private readonly origin: string,
  ) {}

  async issues(slug: string, sceneId?: string): Promise<Issue[]> {
    return this.check(selectScenes((await this.store.read(slug)).project, sceneId));
  }

  async start(
    slug: string,
    { sceneId }: { sceneId?: string | undefined },
  ): Promise<{ jobId: string } | { issues: Issue[] }> {
    const { project } = await this.store.read(slug);
    if (sceneId !== undefined && !project.scenes.some((s) => s.id === sceneId))
      throw new RejectedError("シーンが見つかりません");
    const issues = await this.check(selectScenes(project, sceneId));
    if (issues.some((i) => i.level === "error")) return { issues };
    if ([...this.jobs.values()].some((j) => j.state === "running"))
      throw new BusyError("書き出し中です");

    const jobId = randomUUID();
    const { cancelSignal, cancel } = makeCancelSignal();
    let isCancelled = false;
    const job: ExportStatus & { cancel: () => void } = {
      state: "running",
      progress: 0,
      outPath: null,
      message: null,
      cancel: () => {
        isCancelled = true;
        cancel();
      },
    };
    this.jobs.set(jobId, job);

    const name = `${timestamp(new Date())}${sceneId === undefined ? "" : `-${sceneId}`}.mp4`;
    const outputLocation = path.join(this.store.dir(slug), "out", name);
    const inputProps: HighlightProps = {
      project,
      mediaBaseUrl: `${this.origin}/media/${slug}`,
      variant: "original",
      ...(sceneId === undefined ? {} : { sceneId }),
    };
    const run = async () => {
      await mkdir(path.dirname(outputLocation), { recursive: true });
      const serveUrl = await bundleVideo();
      const composition = await selectComposition({ serveUrl, id: COMPOSITION_ID, inputProps });
      if (isCancelled) throw new Error("cancelled");
      await renderMedia({
        serveUrl,
        composition,
        inputProps,
        codec: "h264",
        audioCodec: "aac",
        outputLocation,
        cancelSignal,
        onProgress: ({ progress }) => (job.progress = Math.min(progress, 0.99)),
      });
    };
    void run().then(
      () => Object.assign(job, { state: "done", progress: 1, outPath: outputLocation }),
      async (error: unknown) => {
        await rm(outputLocation, { force: true, maxRetries: 5, retryDelay: 100 }).catch(
          () => undefined,
        );
        if (isCancelled) job.state = "cancelled";
        else {
          job.message = `書き出しに失敗しました: ${error instanceof Error ? error.message.slice(0, 500) : ""}`;
          job.state = "failed";
        }
      },
    );
    return { jobId };
  }

  status(jobId: string): ExportStatus | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    const { state, progress, outPath, message } = job;
    return { state, progress, outPath, message };
  }

  cancel(jobId: string): void {
    this.jobs.get(jobId)?.cancel();
  }

  private async check(project: Project): Promise<Issue[]> {
    const missing = new Set<string>();
    await Promise.all(
      project.sources.map((s) => access(s.path).catch(() => void missing.add(s.id))),
    );
    const lost = project.scenes
      .filter((s) => s.clips.some((c) => missing.has(c.sourceId)))
      .map((s): Issue => ({
        level: "error",
        sceneId: s.id,
        code: "source-missing",
        message: "動画のファイルが見つかりません",
      }));
    const { news, teams } = project;
    const isEndLost = [news?.opening, news?.closing].some((c) => c && missing.has(c.sourceId));
    if (isEndLost)
      lost.push({
        level: "error",
        sceneId: null,
        code: "source-missing",
        message: "冒頭か整列の動画のファイルが見つかりません",
      });
    if (news)
      for (const { name, logo } of [teams.first, teams.last]) {
        const isFound = !logo || (isImage(logo) && (await exists(logo)));
        if (!isFound)
          lost.push({
            level: "error",
            sceneId: null,
            code: "logo-missing",
            message: `${name}のロゴの画像（png、jpg、webp）が見つかりません`,
          });
      }
    return [...lost, ...findIssues(project)];
  }
}
