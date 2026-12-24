import { useEffect, useState } from "react";
import type { Issue } from "../../../core/checks";
import type { Project } from "../../../core/schema";
import { ApiError, type ExportStatus } from "../../api/client";
import { useClient } from "../../api/ClientContext";
import { useAction } from "../../hooks/useAction";
import type { SaveState } from "../../store/EditorStore";

const POLL_MS = 1000;

export type ExportPanelProps = {
  slug: string;
  project: Project;
  saveState: SaveState;
  sceneId: string | null;
  onSelectScene: (sceneId: string) => void;
};

export const useExportPanel = ({ slug, project, saveState, sceneId }: ExportPanelProps) => {
  const client = useClient();
  const { isBusy, error, run } = useAction();
  const [checked, setChecked] = useState<{ project: Project; issues: Issue[] } | null>(null);
  // 画面を開き直しても、書き出しの続きを見られるようにする
  const key = `export:${slug}`;
  const [jobId, setJobId] = useState(() => sessionStorage.getItem(key));
  const [status, setStatus] = useState<ExportStatus | null>(null);

  // 確認も書き出しも、保存されている内容に対して行う
  useEffect(() => {
    if (saveState !== "saved") return;
    let isActive = true;
    void run(async () => {
      const issues = await client.issues(slug);
      if (isActive) setChecked({ project, issues });
    });
    return () => {
      isActive = false;
    };
  }, [client, slug, project, saveState, run]);

  useEffect(() => {
    if (jobId === null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isActive = true;
    const check = async () => {
      let next: ExportStatus | null = null;
      try {
        next = await client.exportStatus(jobId);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) {
          // サーバーを起動し直すと、書き出しは残らない
          sessionStorage.removeItem(key);
          if (isActive) setStatus(null);
          return;
        }
      }
      if (!isActive) return;
      if (next) setStatus(next);
      if (!next || next.state === "running") timer = setTimeout(() => void check(), POLL_MS);
    };
    void check();
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [client, jobId, key]);

  const isChecked = saveState === "saved" && checked?.project === project;
  const issues = checked?.issues ?? [];
  const canStart = isChecked && !isBusy && status?.state !== "running";
  const hasError = (id?: string) =>
    issues.some((i) => i.level === "error" && (id === undefined || i.sceneId === id));

  return {
    issues,
    isChecked,
    status,
    error,
    canExportAll: canStart && !hasError(),
    canExportScene: canStart && sceneId !== null && !hasError(sceneId),
    start: (id?: string) =>
      run(async () => {
        const { jobId: next } = await client.startExport(slug, id);
        sessionStorage.setItem(key, next);
        setStatus({ state: "running", progress: 0, outPath: null, message: null });
        setJobId(next);
      }),
    cancel: () => run(async () => jobId !== null && (await client.cancelExport(jobId))),
  };
};
