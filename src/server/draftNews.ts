import { newsSettings } from "../core/newsDefaults";
import { draftScenario } from "../core/scenario";
import type { Project } from "../core/schema";
import { RejectedError } from "./errors";
import type { ProjectStore } from "./projects";

/** シナリオの下書きを作る。色と回の名前は、最後に作ったニュースから引き継ぐ */
export const draftNews = async (
  store: ProjectStore,
  slug: string,
): Promise<{ revision: string; project: Project }> => {
  if (!(await store.read(slug)).project.game)
    throw new RejectedError("先に試合を取り込んでください");
  const last = await store.findOther(slug, (p) => p.news !== undefined);
  return store.update(slug, (project) => {
    const drafted = draftScenario(project);
    if (project.news || !last?.news) return drafted;
    const { round, theme } = last.news;
    return { ...drafted, news: { ...(drafted.news ?? newsSettings()), round, theme } };
  });
};
