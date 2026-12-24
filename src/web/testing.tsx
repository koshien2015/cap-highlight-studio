import type { ReactNode } from "react";
import type { Project } from "../core/schema";
import { ApiError, type Client, type Loaded } from "./api/client";
import { ClientProvider } from "./api/ClientContext";

/** サーバーの代わりに、メモリの中の編集データを読み書きする */
type FakeClient = Client & {
  current: Project;
  saves: number;
  delay: number;
  isDown: boolean;
  /** 画面の外（Claude など）からの変更 */
  changeOutside(fn: (p: Project) => Project): Loaded;
};

export const fakeClient = (initial: Project, overrides: Partial<Client> = {}): FakeClient => {
  let version = 1;
  const revision = () => `r${version}`;
  const wait = async () => {
    if (client.delay) await new Promise((r) => setTimeout(r, client.delay));
    if (client.isDown) throw new TypeError("fetch failed");
  };
  const client: FakeClient = {
    current: initial,
    saves: 0,
    delay: 0,
    isDown: false,
    changeOutside(fn) {
      client.current = fn(client.current);
      version++;
      return { revision: revision(), project: client.current };
    },
    listProjects: async () => [],
    createProject: async () => ({ slug: "new", revision: revision(), project: client.current }),
    readProject: async () => {
      await wait();
      return { revision: revision(), project: client.current };
    },
    readRevision: async () => {
      await wait();
      return revision();
    },
    saveProject: async (_slug, project, base) => {
      await wait();
      if (base !== revision())
        throw new ApiError(409, "他で変更されています", { revision: revision() });
      client.saves++;
      client.current = project;
      version++;
      return revision();
    },
    importGame: async () => ({ revision: revision(), project: client.current }),
    draftScenario: async () => ({ revision: revision(), project: client.current }),
    browse: async () => ({ dir: "C:\\", parent: null, dirs: [], videos: [] }),
    addSource: async () => ({ revision: revision(), project: client.current }),
    relinkSource: async () => ({ revision: revision(), project: client.current }),
    removeSource: async () => ({ revision: revision(), project: client.current }),
    sourceStatus: async () => ({ state: "ready" as const, progress: 1, message: null }),
    issues: async () => [],
    startExport: async () => ({ jobId: "job" }),
    exportStatus: async () => ({
      state: "running" as const,
      progress: 0.5,
      outPath: null,
      message: null,
    }),
    cancelExport: async () => undefined,
    ...overrides,
  };
  return client;
};

export const withClient = (client: Client, children: ReactNode) => (
  <ClientProvider value={client}>{children}</ClientProvider>
);
