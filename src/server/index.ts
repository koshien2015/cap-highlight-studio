import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createNetServer } from "node:net";
import path from "node:path";
import { getRequestListener } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app";
import { KEEP_ALIVE_MS } from "./listen";
import { ProjectStore } from "./projects";

const ROOT = path.resolve(import.meta.dirname, "../..");
const WEB = path.join(ROOT, "dist/web");
const HOST = "127.0.0.1";
const isDev = process.argv.includes("--dev");

const isFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createNetServer()
      .once("error", () => resolve(false))
      .listen(port, HOST, () => probe.close(() => resolve(true)));
  });
const findPort = async (port: number): Promise<number> =>
  (await isFree(port)) ? port : findPort(port + 1);

const openBrowser = (url: string) => {
  const [command, args] =
    process.platform === "win32"
      ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
      : process.platform === "darwin"
        ? ["open", [url]]
        : ["xdg-open", [url]];
  execFile(command as string, args as string[], () => undefined);
};

const port = await findPort(Number(process.env.PORT) || 4310);
const store = new ProjectStore(process.env.CAP_PROJECTS_DIR ?? path.join(ROOT, "projects"));
const app = createApp({ store, port });

if (isDev) {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({
    configFile: path.join(ROOT, "vite.config.ts"),
    server: { middlewareMode: true },
  });
  const handle = getRequestListener(app.fetch);
  createServer({ keepAliveTimeout: KEEP_ALIVE_MS }, (req, res) => {
    if (/^\/(api|media)\//.test(req.url ?? "")) void handle(req, res);
    else vite.middlewares(req, res);
  }).listen(port, HOST);
} else {
  if (!existsSync(WEB))
    throw new Error("画面がまだ作られていません。先に yarn build を実行してください");
  app.use("*", serveStatic({ root: path.relative(process.cwd(), WEB) || "." }));
  createServer({ keepAliveTimeout: KEEP_ALIVE_MS }, getRequestListener(app.fetch)).listen(
    port,
    HOST,
  );
}

const url = `http://${HOST}:${port}/`;
process.stdout.write(`起動しました: ${url}\n終了するときは、この画面で Ctrl+C を押してください\n`);
if (!isDev && !process.env.CAP_NO_BROWSER) openBrowser(url);
