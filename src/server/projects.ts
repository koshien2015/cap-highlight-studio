import { createHash, randomInt } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { createProject, parseProject, type FieldError, type Project } from "../core/schema";
import { timestamp } from "./timestamp";

export type WriteResult =
  | { ok: true; revision: string }
  | { ok: false; reason: "conflict"; revision: string }
  | { ok: false; reason: "invalid"; errors: FieldError[] };

export class ProjectNotFoundError extends Error {
  override name = "ProjectNotFoundError";
}
export class InvalidProjectError extends Error {
  override name = "InvalidProjectError";
  constructor(readonly errors: FieldError[]) {
    super("project.json を読み込めません");
  }
}

const SLUG = /^[0-9a-z-]+$/;
const FILE = "project.json";
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const serialize = (project: Project) => `${JSON.stringify(project, null, 2)}\n`;

const newSlug = (now: Date): string =>
  `${timestamp(now)}-${randomInt(36 ** 4)
    .toString(36)
    .padStart(4, "0")}`;

const BUSY = new Set(["EPERM", "EACCES", "EBUSY"]);
/** Windows では、他が読んでいる間は置き換えに失敗するので、少し待ってやり直す */
const replaceFile = async (from: string, to: string): Promise<void> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(from, to);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? "";
      if (!BUSY.has(code) || attempt >= 30) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(attempt * 10, 100)));
    }
  }
};

export class ProjectStore {
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(private readonly rootDir: string) {}

  dir(slug: string): string {
    if (!SLUG.test(slug)) throw new ProjectNotFoundError(slug);
    return path.join(this.rootDir, slug);
  }

  async list(): Promise<{ slug: string; title: string; updatedAt: string }[]> {
    await mkdir(this.rootDir, { recursive: true });
    const entries = await readdir(this.rootDir, { withFileTypes: true });
    const items = await Promise.all(
      entries
        .filter((e) => e.isDirectory() && SLUG.test(e.name))
        .map(async ({ name: slug }) => {
          const info = await stat(path.join(this.dir(slug), FILE)).catch(() => null);
          if (!info) return [];
          const title = await this.read(slug).then(
            (r) => r.project.title,
            () => "（読み込めません）",
          );
          return [{ slug, title, updatedAt: info.mtime.toISOString() }];
        }),
    );
    return items.flat().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  /** 条件に合う、この編集以外で最後に変えた編集。読めないものは飛ばす */
  async findOther(slug: string, isMatch: (project: Project) => boolean): Promise<Project | null> {
    for (const other of await this.list()) {
      if (other.slug === slug) continue;
      const loaded = await this.read(other.slug).catch(() => null);
      if (loaded && isMatch(loaded.project)) return loaded.project;
    }
    return null;
  }

  async create(title: string): Promise<{ slug: string; revision: string; project: Project }> {
    const slug = newSlug(new Date());
    const project = createProject(title);
    const text = serialize(project);
    await mkdir(this.rootDir, { recursive: true });
    await mkdir(this.dir(slug));
    await writeFile(path.join(this.dir(slug), FILE), text, { flag: "wx" });
    return { slug, revision: hash(text), project };
  }

  async revision(slug: string): Promise<string> {
    return hash(await this.readText(slug));
  }

  async read(slug: string): Promise<{ revision: string; project: Project }> {
    const text = await this.readText(slug);
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (error) {
      throw new InvalidProjectError([{ path: "", message: String(error) }]);
    }
    const result = parseProject(json);
    if (!result.ok) throw new InvalidProjectError(result.errors);
    return { revision: hash(text), project: result.project };
  }

  write(slug: string, project: unknown, baseRevision: string): Promise<WriteResult> {
    return this.exclusive(slug, async () => {
      const current = await this.revision(slug);
      if (current !== baseRevision) return { ok: false, reason: "conflict", revision: current };
      const result = parseProject(project);
      if (!result.ok) return { ok: false, reason: "invalid", errors: result.errors };
      return { ok: true, revision: await this.save(slug, result.project) };
    });
  }

  /** 今の版を読んで書き換える。サーバー側の処理（取り込みなど）が使う */
  update(
    slug: string,
    fn: (project: Project) => Project,
  ): Promise<{ revision: string; project: Project }> {
    return this.exclusive(slug, async () => {
      const result = parseProject(fn((await this.read(slug)).project));
      if (!result.ok) throw new InvalidProjectError(result.errors);
      return { revision: await this.save(slug, result.project), project: result.project };
    });
  }

  private async readText(slug: string): Promise<string> {
    try {
      return await readFile(path.join(this.dir(slug), FILE), "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new ProjectNotFoundError(slug);
      throw error;
    }
  }

  private async save(slug: string, project: Project): Promise<string> {
    const target = path.join(this.dir(slug), FILE);
    const text = serialize(project);
    await writeFile(`${target}.tmp`, text);
    await copyFile(target, path.join(this.dir(slug), "project.prev.json"));
    await replaceFile(`${target}.tmp`, target);
    return hash(text);
  }

  /** 同じ編集への書き込みを1つずつ行う */
  private exclusive<T>(slug: string, task: () => Promise<T>): Promise<T> {
    const run = (this.queues.get(slug) ?? Promise.resolve()).then(task, task);
    this.queues.set(
      slug,
      run.catch(() => undefined),
    );
    return run;
  }
}
