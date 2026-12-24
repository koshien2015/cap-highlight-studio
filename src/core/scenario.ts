import { correctedGame } from "./display";
import { BATTERY, batting, fielding, finalResult, scoreLabel, walkOff } from "./news";
import { newsSettings, sceneNews } from "./newsDefaults";
import type { AtBat, BaseState, Game, Project, SceneNews } from "./schema";
import { addScene } from "./scenes";

/** 点の入らない場面も含めて、このくらいまで選ぶ */
const TARGET_SCENES = 10;
/** 実況が1秒に読む文字数の目安 */
const CHARS_PER_SEC = 6;

export const readingSeconds = (script: string): number =>
  script.replace(/[\s、。，．・「」『』（）!！?？-]/g, "").length / CHARS_PER_SEC;

const runsOf = (a: AtBat): number => a.after.score[batting(a)] - a.before.score[batting(a)];
const isScoringPosition = ({ bases }: BaseState): boolean => bases[1] || bases[2];

/** 点の入らない場面を、見せたい順に並べる。0 は選ばない */
const interest = (a: AtBat): number => {
  const isEscape = a.after.outs === 3 && isScoringPosition(a.before);
  if (a.resultCode === 7) return 5;
  if (a.resultCode === 6) return 4;
  // ゴロやフライは守備が見られるので、三振より先に選ぶ
  if (isEscape && [3, 4, 10, 15].includes(a.resultCode ?? 0)) return 3;
  if (a.resultCode === 10) return 2;
  if (isEscape && [1, 11].includes(a.resultCode ?? 0)) return 1;
  return 0;
};

const chooseAtBats = (atBats: readonly AtBat[]): AtBat[] => {
  const scoring = atBats.filter((a) => runsOf(a) > 0);
  const others = atBats
    .filter((a) => runsOf(a) <= 0 && interest(a) > 0)
    .sort((a, b) => interest(b) - interest(a))
    .slice(0, Math.max(0, TARGET_SCENES - scoring.length));
  return [...scoring, ...others];
};

const OUTS = ["無死", "一死", "二死", "三死"];
const describeSituation = ({ outs, bases }: BaseState): string => {
  const on = ["一", "二", "三"].filter((_, i) => bases[i]);
  const runners = on.length === 0 ? "走者なし" : on.length === 3 ? "満塁" : `${on.join("、")}塁`;
  return `${OUTS[outs]}${runners}`;
};

const HITS: Record<number, string> = { 6: "ツーベースヒット", 7: "スリーベースヒット" };
const OUT_RESULTS: Record<number, string> = {
  1: "三振",
  3: "ゴロ",
  4: "フライ",
  10: "併殺",
  11: "見逃し三振",
  15: "フライ",
};

type Names = { teams: Project["teams"]; game: Game };

const writeScript = (a: AtBat, { teams, game }: Names): string => {
  const name = (id: number | null) => game.players[String(id)] || "選手";
  const side = batting(a);
  const other = fielding(a);
  const when = `${a.inning}回${a.half === "top" ? "表" : "裏"}`;
  const team = teams[side].shortName;
  const situation = describeSituation(a.before);
  const runs = runsOf(a);

  if (runs > 0) {
    const { before, after } = a;
    // 読み上げるので、攻撃側の得点を先に書く
    const label = scoreLabel(a);
    const reason =
      label === BATTERY ? `${name(a.batterId)}の打席での${label}` : `${name(a.batterId)}の${label}`;
    const score = `${after.score[side]}-${after.score[other]}`;
    const behind = before.score[side] - before.score[other];
    const now = after.score[side] - after.score[other];
    const head = `${when}、${team}は${situation}から、${reason}で${runs}点`;
    if (before.score.first === 0 && before.score.last === 0) return `${head}を先制。`;
    if (now === 0) return `${head}。${score}の同点に追いつく。`;
    if (behind < 0 && now > 0) return `${head}。${score}と逆転。`;
    if (behind === 0) return `${head}。${score}と勝ち越す。`;
    return `${head}。${score}とする。`;
  }
  const hit = HITS[a.resultCode ?? 0];
  if (hit) return `${when}、${team}は${name(a.batterId)}が${hit}。`;
  const out = OUT_RESULTS[a.resultCode ?? 0];
  if (out)
    return `${when}、${situation}の場面。${name(a.pitcherId)}が、${name(a.batterId)}を${out}に打ち取る。`;
  return `${when}、${situation}で${name(a.batterId)}の打席。`;
};

const draftScene = (a: AtBat, names: Names, seenPitchers: Set<number>): SceneNews => {
  const isStarter = names.game.atBats.find((x) => x.half === a.half)?.pitcherId === a.pitcherId;
  const isNew = a.pitcherId !== null && !seenPitchers.has(a.pitcherId);
  if (a.pitcherId !== null) seenPitchers.add(a.pitcherId);
  return sceneNews({
    script: writeScript(a, names),
    situation: isScoringPosition(a.before),
    tag: isNew
      ? { who: "pitcher", label: isStarter ? "先発" : "中継ぎ" }
      : a.resultCode === 8
        ? { who: "batter", label: "打者" }
        : null,
  });
};

const writeEnding = ({ teams, game }: Names): { heading: string; closingScript: string } => {
  const result = finalResult(game);
  const score = game.atBats.at(-1)?.after.score;
  if (!result || !score) return { heading: "", closingScript: "" };
  const text = [score.first, score.last].sort((a, b) => b - a).join("-");
  if (!result.winner)
    return { heading: `${text} 引き分け`, closingScript: `試合は${text}の引き分け。` };
  const winner = teams[result.winner].shortName;
  const win = walkOff(game) ? "サヨナラ勝ち" : "勝利";
  return { heading: `${winner}、${win}`, closingScript: `試合は${text}で、${winner}が${win}。` };
};

/** スコアからシナリオの下書きを作る。選び済みの打席と、書いてある内容は変えない */
export const draftScenario = (project: Project): Project => {
  const game = correctedGame(project);
  if (!game) return project;
  const names: Names = { teams: project.teams, game };
  const withScenes =
    project.scenes.length > 0
      ? project
      : chooseAtBats(game.atBats).reduce((p, a) => addScene(p, a.id), project);

  const seenPitchers = new Set<number>();
  const news = project.news ?? {
    ...newsSettings(),
    round: project.eventTitle.main,
    openingScript: `${project.teams.first.shortName}対${project.teams.last.shortName}の試合です。`,
    ...writeEnding(names),
  };
  return {
    ...withScenes,
    news,
    scenes: withScenes.scenes.map((scene) => {
      const atBat = game.atBats.find((a) => a.id === scene.atBatId);
      if (!atBat) return scene;
      const draft = draftScene(atBat, names, seenPitchers);
      return scene.news ? scene : { ...scene, news: draft };
    }),
  };
};
