import { parseProject, type FieldError, type Project } from "../../core/schema";
import { ApiError, messageOf, type Client, type Loaded } from "../api/client";

export type SaveState = "saved" | "saving" | "invalid" | "conflict" | "offline";
export type EditorState = {
  project: Project | null;
  saveState: SaveState;
  errors: FieldError[];
  /** 開けなかったときの理由 */
  loadError: string | null;
  canUndo: boolean;
  canRedo: boolean;
};

const SAVE_DELAY_MS = 500;
const POLL_MS = 2000;
const HISTORY = 200;

/** 編集データをファイルと同期する。Claude などが project.json を直接変えることもある */
export class EditorStore {
  state: EditorState = {
    project: null,
    saveState: "saved",
    errors: [],
    loadError: null,
    canUndo: false,
    canRedo: false,
  };
  private revision = "";
  private saved: Project | null = null;
  private past: Project[] = [];
  private future: Project[] = [];
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private pollTimer: ReturnType<typeof setInterval> | undefined;
  private saving: Promise<void> | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly client: Client,
    private readonly slug: string,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;

  async start(): Promise<void> {
    this.pollTimer = setInterval(() => void this.poll(), POLL_MS);
    await this.reload();
  }

  stop(): void {
    clearInterval(this.pollTimer);
    clearTimeout(this.saveTimer);
    if (this.isDirty() && this.state.saveState !== "conflict") void this.save();
  }

  update = (fn: (project: Project) => Project): void => {
    const { project } = this.state;
    if (!project) return;
    const next = fn(project);
    if (next === project) return;
    this.past = [...this.past, project].slice(-HISTORY);
    this.future = [];
    this.change(next);
  };

  undo = (): void => {
    const previous = this.past.pop();
    if (!previous || !this.state.project) return;
    this.future.push(this.state.project);
    this.change(previous);
  };

  redo = (): void => {
    const next = this.future.pop();
    if (!next || !this.state.project) return;
    this.past.push(this.state.project);
    this.change(next);
  };

  resolveConflict = async (choice: "mine" | "theirs"): Promise<void> => {
    if (choice === "theirs") return this.reload();
    try {
      this.revision = await this.client.readRevision(this.slug);
      this.set({ saveState: "saving" });
      await this.save();
    } catch {
      this.set({ saveState: "conflict" });
    }
  };

  /** 取り込みなど、サーバーが project.json を書き換える処理を行う */
  runOnServer = async (task: () => Promise<Loaded>): Promise<void> => {
    clearTimeout(this.saveTimer);
    await this.saving;
    if (this.isDirty()) await this.save();
    if (this.isDirty())
      throw new ApiError(409, "未保存の変更があります。先に解決してください", null);
    const { project } = this.state;
    const loaded = await task();
    if (this.state.project === project) return this.adopt(loaded);
    // 処理の間に変更があったら、黙って消さずに選んでもらう
    clearTimeout(this.saveTimer);
    this.set({ saveState: "conflict" });
  };

  private isDirty = () => this.state.project !== this.saved;

  private set(patch: Partial<EditorState>): void {
    this.state = {
      ...this.state,
      ...patch,
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
    };
    for (const listener of this.listeners) listener();
  }

  private change(project: Project): void {
    // 衝突しているときは、どちらを残すか選ばれるまで保存しない
    if (this.state.saveState === "conflict") return this.set({ project });
    this.set({ project, saveState: "saving" });
    this.schedule(SAVE_DELAY_MS);
  }

  private schedule(delay: number): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.save(), delay);
  }

  private adopt({ revision, project }: Loaded): void {
    this.revision = revision;
    this.saved = project;
    this.past = [];
    this.future = [];
    this.set({ project, saveState: "saved", errors: [], loadError: null });
  }

  private async reload(): Promise<void> {
    try {
      const { project } = this.state;
      const loaded = await this.client.readProject(this.slug);
      if (this.state.project === project) return this.adopt(loaded);
      clearTimeout(this.saveTimer);
      this.set({ saveState: "conflict" });
    } catch (error) {
      if (this.state.project) this.set({ saveState: "offline" });
      else
        this.set({
          loadError: messageOf(error),
          errors: error instanceof ApiError ? (error.body?.errors ?? []) : [],
        });
    }
  }

  private save(): Promise<void> {
    this.saving ??= this.saveOnce().finally(() => {
      this.saving = null;
      // 保存している間に変わった分を、続けて保存する
      if (this.isDirty() && this.state.saveState === "saving") this.schedule(0);
    });
    return this.saving;
  }

  private async saveOnce(): Promise<void> {
    const { project } = this.state;
    if (!project || !this.isDirty()) return this.set({ saveState: "saved", errors: [] });
    const checked = parseProject(project);
    if (!checked.ok) return this.set({ saveState: "invalid", errors: checked.errors });
    try {
      this.revision = await this.client.saveProject(this.slug, project, this.revision);
      this.saved = project;
      this.set({ saveState: this.isDirty() ? "saving" : "saved", errors: [] });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409)
        return this.set({ saveState: "conflict" });
      if (error instanceof ApiError && error.status === 422)
        return this.set({ saveState: "invalid", errors: error.body?.errors ?? [] });
      this.set({ saveState: "offline" });
    }
  }

  private async poll(): Promise<void> {
    if (this.saving || this.state.saveState === "conflict") return;
    if (this.state.saveState === "offline" && this.isDirty()) return this.save();
    const before = this.revision;
    const revision = await this.client.readRevision(this.slug).catch(() => null);
    // 確認している間に自分で保存したときは、次の回に任せる
    if (revision === null || this.saving || before !== this.revision) return;
    if (revision === this.revision) {
      if (this.state.saveState === "offline") this.set({ saveState: "saved" });
    } else if (this.isDirty()) this.set({ saveState: "conflict" });
    else await this.reload();
  }
}
