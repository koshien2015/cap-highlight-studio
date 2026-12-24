import type { Project } from "../core/schema";
import { fetchGame, parseGameUrl } from "../scoresheet/api";
import { RejectedError } from "./errors";
import type { ProjectStore } from "./projects";

export const importGame = async (
  store: ProjectStore,
  slug: string,
  url: string,
  fetchFn: typeof fetch,
): Promise<{ revision: string; project: Project }> => {
  const gameId = parseGameUrl(url);
  if (!gameId) throw new RejectedError("scoresheet の試合ページの URL を貼ってください");
  const result = await fetchGame(gameId, fetchFn);
  if (!result.ok) throw new RejectedError(result.message);
  const { game, teams } = result;

  return store.update(slug, (project) => {
    const previous = project.game;
    const isSameGame = previous?.gameId === game.gameId;
    if (previous && !isSameGame && project.scenes.length > 0)
      throw new RejectedError("別の試合です。新しい編集を作ってから取り込んでください");

    const ids = new Set(game.atBats.map((a) => a.id));
    const lost = project.scenes.filter((s) => !ids.has(s.atBatId));
    if (lost.length > 0) {
      const names = lost.map((s) => {
        const a = previous?.atBats.find((x) => x.id === s.atBatId);
        return a ? `${a.inning}回${a.half === "top" ? "表" : "裏"} ${a.order}番` : s.atBatId;
      });
      throw new RejectedError(
        `使っている打席が scoresheet からなくなっています: ${names.join("、")}`,
      );
    }
    if (isSameGame) return { ...project, game };
    const team = (side: "first" | "last") => ({
      ...project.teams[side],
      name: teams[side],
      shortName: teams[side],
    });
    return {
      ...project,
      game,
      corrections: { players: {}, atBats: {} },
      eventTitle: { ...project.eventTitle, main: game.title || project.eventTitle.main },
      teams: { first: team("first"), last: team("last") },
    };
  });
};
