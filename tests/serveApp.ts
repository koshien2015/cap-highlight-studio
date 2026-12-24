import { listenApp } from "../src/server/listen";
import type { ProjectStore } from "../src/server/projects";

/** 書き出しは動画を HTTP で読むので、本物のポートで待ち受ける */
export const serveApp = async (store: ProjectStore, fetchFn?: typeof fetch) => {
  const { origin, close } = await listenApp({ store, ...(fetchFn ? { fetchFn } : {}) });
  const api = async (method: string, url: string, body?: unknown) => {
    const response = await fetch(`${origin}${url}`, {
      method,
      headers: { "content-type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  };
  const waitExport = async (jobId: string) => {
    for (;;) {
      const { body } = await api("GET", `/api/exports/${jobId}`);
      if (body.state !== "running") return body;
      await new Promise((r) => setTimeout(r, 100));
    }
  };
  return { api, waitExport, close };
};
