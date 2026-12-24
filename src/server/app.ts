import { Hono } from "hono";
import { z } from "zod";
import { draftNews } from "./draftNews";
import { RejectedError } from "./errors";
import { BusyError, Exporter } from "./exporter";
import { importGame } from "./importGame";
import { browse, serveFile } from "./media";
import { SourceManager } from "./sources";
import { InvalidProjectError, ProjectNotFoundError, type ProjectStore } from "./projects";

export type AppDeps = { store: ProjectStore; port: number; fetchFn?: typeof fetch };

const isLoopback = (origin: string): boolean =>
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

export const createApp = ({ store, port, fetchFn = fetch }: AppDeps): Hono => {
  const app = new Hono();
  const sources = new SourceManager(store);
  const exporter = new Exporter(store, `http://127.0.0.1:${port}`);
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];

  // 他のサイトや、名前を付け替えた DNS から操作されないようにする
  app.use(async (c, next) => {
    const origin = c.req.header("origin");
    if (!hosts.includes(c.req.header("host") ?? ""))
      return c.json({ message: "許可されていない接続です" }, 403);
    // 書き出し中の Remotion は別のポートから動画だけを読む
    const isAllowed = c.req.path.startsWith("/media/")
      ? isLoopback
      : (o: string) => hosts.some((h) => o === `http://${h}`);
    if (origin && !isAllowed(origin)) return c.json({ message: "許可されていない接続です" }, 403);
    await next();
  });

  app.onError((error, c) => {
    if (error instanceof BusyError) return c.json({ message: error.message }, 409);
    if (error instanceof ProjectNotFoundError)
      return c.json({ message: "編集が見つかりません" }, 404);
    if (error instanceof InvalidProjectError)
      return c.json({ message: error.message, errors: error.errors }, 422);
    if (error instanceof RejectedError) return c.json({ message: error.message }, 422);
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return c.json({ message: "要求の形が違います" }, 400);
    return c.json({ message: `処理に失敗しました: ${error.message}` }, 500);
  });

  app.get("/api/projects", async (c) => c.json(await store.list()));
  app.post("/api/projects", async (c) => {
    const { title } = z.object({ title: z.string().trim().min(1) }).parse(await c.req.json());
    return c.json(await store.create(title), 201);
  });
  app.get("/api/projects/:slug", async (c) => c.json(await store.read(c.req.param("slug"))));
  app.get("/api/projects/:slug/revision", async (c) =>
    c.json({ revision: await store.revision(c.req.param("slug")) }),
  );
  app.put("/api/projects/:slug", async (c) => {
    const body = z
      .object({ project: z.unknown(), baseRevision: z.string() })
      .parse(await c.req.json());
    const result = await store.write(c.req.param("slug"), body.project, body.baseRevision);
    if (result.ok) return c.json({ revision: result.revision });
    return result.reason === "conflict"
      ? c.json({ message: "他で変更されています", revision: result.revision }, 409)
      : c.json({ message: "入力に誤りがあります", errors: result.errors }, 422);
  });
  app.post("/api/projects/:slug/import", async (c) => {
    const { url } = z.object({ url: z.string() }).parse(await c.req.json());
    return c.json(await importGame(store, c.req.param("slug"), url, fetchFn));
  });

  app.post("/api/projects/:slug/scenario", async (c) =>
    c.json(await draftNews(store, c.req.param("slug"))),
  );

  const pathBody = z.object({ path: z.string().min(1) });
  app.get("/api/fs", async (c) => c.json(await browse(c.req.query("dir") ?? null)));
  app.post("/api/projects/:slug/sources", async (c) => {
    const { path } = pathBody.parse(await c.req.json());
    return c.json(await sources.add(c.req.param("slug"), path));
  });
  app.patch("/api/projects/:slug/sources/:id", async (c) => {
    const { path } = pathBody.parse(await c.req.json());
    return c.json(await sources.relink(c.req.param("slug"), c.req.param("id"), path));
  });
  app.delete("/api/projects/:slug/sources/:id", async (c) =>
    c.json(await sources.remove(c.req.param("slug"), c.req.param("id"))),
  );
  app.get("/api/projects/:slug/sources/:id/status", async (c) =>
    c.json(await sources.status(c.req.param("slug"), c.req.param("id"))),
  );
  app.get("/media/:slug/:variant/:id", async (c) => {
    const { slug, variant, id } = c.req.param();
    const file =
      variant === "logo"
        ? await sources.logo(slug, id)
        : await sources.file(slug, id, variant === "proxy" ? "proxy" : "original");
    if (!file) return c.json({ message: "ファイルが見つかりません" }, 404);
    const response = await serveFile(file, c.req.header("range") ?? null);
    const origin = c.req.header("origin");
    if (origin) {
      response.headers.set("Access-Control-Allow-Origin", origin);
      response.headers.set(
        "Access-Control-Expose-Headers",
        "Content-Range, Content-Length, Accept-Ranges",
      );
      response.headers.set("Vary", "Origin");
    }
    return response;
  });

  app.get("/api/projects/:slug/issues", async (c) =>
    c.json(await exporter.issues(c.req.param("slug"))),
  );
  app.post("/api/projects/:slug/exports", async (c) => {
    const { sceneId } = z.object({ sceneId: z.string().optional() }).parse(await c.req.json());
    const result = await exporter.start(c.req.param("slug"), { sceneId });
    return "issues" in result
      ? c.json({ message: "書き出せない場面があります", ...result }, 422)
      : c.json(result, 202);
  });
  app.get("/api/exports/:jobId", (c) => {
    const status = exporter.status(c.req.param("jobId"));
    return status ? c.json(status) : c.json({ message: "書き出しが見つかりません" }, 404);
  });
  app.delete("/api/exports/:jobId", (c) => {
    exporter.cancel(c.req.param("jobId"));
    return c.json({});
  });

  return app;
};
