import type { Issue } from "../../core/checks";
import type { FieldError, Project } from "../../core/schema";
import type { ExportStatus } from "../../server/exporter";
import type { Listing } from "../../server/media";
import type { SourceStatus } from "../../server/sources";

export type { ExportStatus, Listing, SourceStatus };
export type Loaded = { revision: string; project: Project };
export type ProjectSummary = { slug: string; title: string; updatedAt: string };

export class ApiError extends Error {
  override name = "ApiError";
  constructor(
    readonly status: number,
    message: string,
    readonly body: { revision?: string; errors?: FieldError[]; issues?: Issue[] } | null,
  ) {
    super(message);
  }
}

export type Client = {
  listProjects(): Promise<ProjectSummary[]>;
  createProject(title: string): Promise<Loaded & { slug: string }>;
  readProject(slug: string): Promise<Loaded>;
  readRevision(slug: string): Promise<string>;
  saveProject(slug: string, project: Project, baseRevision: string): Promise<string>;
  importGame(slug: string, url: string): Promise<Loaded>;
  draftScenario(slug: string): Promise<Loaded>;
  browse(dir: string | null): Promise<Listing>;
  addSource(slug: string, path: string): Promise<Loaded>;
  relinkSource(slug: string, id: string, path: string): Promise<Loaded>;
  removeSource(slug: string, id: string): Promise<Loaded>;
  sourceStatus(slug: string, id: string): Promise<SourceStatus>;
  issues(slug: string): Promise<Issue[]>;
  startExport(slug: string, sceneId?: string): Promise<{ jobId: string }>;
  exportStatus(jobId: string): Promise<ExportStatus>;
  cancelExport(jobId: string): Promise<void>;
};

const request = async <T>(method: string, url: string, body?: unknown): Promise<T> => {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(response.status, json?.message ?? "処理に失敗しました", json);
  return json as T;
};

const project = (slug: string) => `/api/projects/${encodeURIComponent(slug)}`;
const source = (slug: string, id: string) => `${project(slug)}/sources/${encodeURIComponent(id)}`;

export const httpClient: Client = {
  listProjects: () => request("GET", "/api/projects"),
  createProject: (title) => request("POST", "/api/projects", { title }),
  readProject: (slug) => request("GET", project(slug)),
  readRevision: async (slug) =>
    (await request<{ revision: string }>("GET", `${project(slug)}/revision`)).revision,
  saveProject: async (slug, data, baseRevision) =>
    (await request<{ revision: string }>("PUT", project(slug), { project: data, baseRevision }))
      .revision,
  importGame: (slug, url) => request("POST", `${project(slug)}/import`, { url }),
  draftScenario: (slug) => request("POST", `${project(slug)}/scenario`),
  browse: (dir) =>
    request("GET", dir === null ? "/api/fs" : `/api/fs?dir=${encodeURIComponent(dir)}`),
  addSource: (slug, path) => request("POST", `${project(slug)}/sources`, { path }),
  relinkSource: (slug, id, path) => request("PATCH", source(slug, id), { path }),
  removeSource: (slug, id) => request("DELETE", source(slug, id)),
  sourceStatus: (slug, id) => request("GET", `${source(slug, id)}/status`),
  issues: (slug) => request("GET", `${project(slug)}/issues`),
  startExport: (slug, sceneId) => request("POST", `${project(slug)}/exports`, { sceneId }),
  exportStatus: (jobId) => request("GET", `/api/exports/${jobId}`),
  cancelExport: async (jobId) => void (await request("DELETE", `/api/exports/${jobId}`)),
};

export const messageOf = (error: unknown): string =>
  error instanceof ApiError
    ? error.message
    : "手元のサーバーに接続できません。起動しているか確かめてください";
