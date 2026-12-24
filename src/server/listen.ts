import { createServer, type AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import { createApp, type AppDeps } from "./app";

/** 書き出しの準備などで数秒止まっても、画面との接続を切らない（既定は5秒） */
export const KEEP_ALIVE_MS = 120_000;

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = createServer()
      .once("error", reject)
      .listen(0, "127.0.0.1", () => {
        const { port } = s.address() as AddressInfo;
        s.close(() => resolve(port));
      });
  });

/** 書き出しは動画を HTTP で読むので、空いているポートで一時的に待ち受ける */
export const listenApp = async (deps: Omit<AppDeps, "port">) => {
  const port = await freePort();
  const server = serve({
    fetch: createApp({ ...deps, port }).fetch,
    hostname: "127.0.0.1",
    port,
    serverOptions: { keepAliveTimeout: KEEP_ALIVE_MS },
  });
  return { origin: `http://127.0.0.1:${port}`, close: () => void server.close() };
};
