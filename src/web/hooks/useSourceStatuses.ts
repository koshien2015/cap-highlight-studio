import { useEffect, useState } from "react";
import type { Project } from "../../core/schema";
import type { SourceStatus } from "../api/client";
import { useClient } from "../api/ClientContext";

const POLL_MS = 1000;

/** 動画ごとのプレビューの用意の状況。全部済むまで見にいく */
export const useSourceStatuses = (
  slug: string,
  sources: Project["sources"],
): Record<string, SourceStatus> => {
  const client = useClient();
  const [statuses, setStatuses] = useState<Record<string, SourceStatus>>({});
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isActive = true;
    const check = async () => {
      const entries = await Promise.all(
        sources.map(async (s) => [s.id, await client.sourceStatus(slug, s.id)] as const),
      ).catch(() => null);
      if (!isActive) return;
      if (entries) setStatuses(Object.fromEntries(entries));
      if (!entries || entries.some(([, s]) => s.state === "queued" || s.state === "running"))
        timer = setTimeout(() => void check(), POLL_MS);
    };
    void check();
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [client, slug, sources]);
  return statuses;
};
