import {
  createProject,
  parseProject,
  type AtBat,
  type Clip,
  type Game,
  type Pitch,
  type Project,
  type Scene,
} from "./schema";

/** テスト用の打席。1回表、一死二塁で始まり、二塁打で1点入る */
export const atBat = (patch: Partial<AtBat> = {}): AtBat => ({
  id: "first-1-3",
  half: "top",
  inning: 1,
  turn: 1,
  order: 3,
  batterId: 3,
  pitcherId: 11,
  resultCode: 6,
  before: { outs: 1, bases: [false, true, false], score: { first: 0, last: 0 } },
  after: { outs: 1, bases: [false, true, false], score: { first: 1, last: 0 } },
  hasAdvance: false,
  importedPitches: [],
  ...patch,
});

export const gameOf = (atBats: AtBat[]): Game => ({
  gameId: "11111111-1111-4111-8111-111111111111",
  fetchedAt: "2026-12-24T00:00:00.000Z",
  title: "テスト大会",
  date: "2026-12-20",
  players: { "3": "打者三", "11": "投手一" },
  atBats,
});

export const pitch = (patch: Partial<Pitch> = {}): Pitch => ({
  sourceId: "v1",
  time: 10,
  resultTime: 11,
  call: "ball",
  type: 9,
  ...patch,
});

export const scene = (patch: Partial<Scene> = {}): Scene => ({
  id: "s1",
  atBatId: "first-1-3",
  clips: [
    { sourceId: "v1", in: 8, out: 13 },
    { sourceId: "v1", in: 18, out: 26 },
  ],
  pitches: [pitch(), pitch({ time: 20, resultTime: 21, call: "inPlay" })],
  startCount: { ball: 0, strike: 0 },
  overrides: [],
  ...patch,
});

export const projectOf = (scenes: Scene[] = [scene()], atBats: AtBat[] = [atBat()]): Project => ({
  ...createProject("テスト"),
  sources: [
    { id: "v1", path: "C:/videos/1.mp4", fps: 30, duration: 100, width: 1920, height: 1080 },
    { id: "v2", path: "C:/videos/2.mp4", fps: 30, duration: 100, width: 1920, height: 1080 },
  ],
  game: gameOf(atBats),
  scenes,
});

export const withScene = (patch: Partial<Scene>): Project => projectOf([scene(patch)]);
export const withClip = (patch: Partial<Clip>): Project =>
  withScene({ clips: [{ sourceId: "v1", in: 8, out: 13, ...patch }] });
export const withPitch = (patch: Partial<Pitch>): Project => withScene({ pitches: [pitch(patch)] });

export const errorPaths = (input: unknown): string[] => {
  const result = parseProject(input);
  return result.ok ? [] : result.errors.map((e) => e.path);
};
