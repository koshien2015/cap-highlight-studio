import { useEffect, useState } from "react";
import type { ProjectSummary } from "../../api/client";
import { useClient } from "../../api/ClientContext";
import { useAction } from "../../hooks/useAction";

export const useProjectList = (onOpen: (slug: string) => void) => {
  const client = useClient();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [title, setTitle] = useState("");
  const { isBusy, error, run } = useAction();
  useEffect(() => {
    void run(async () => setProjects(await client.listProjects()));
  }, [client, run]);
  const create = () => run(async () => onOpen((await client.createProject(title.trim())).slug));
  return { projects, title, setTitle, create, isBusy, error };
};
