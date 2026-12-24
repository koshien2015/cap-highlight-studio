import withPitches from "../../tests/fixtures/scoresheet/with-pitches.json";
import withoutPitches from "../../tests/fixtures/scoresheet/without-pitches.json";

export const fixtures = { withPitches, withoutPitches };
export type Fixture = (typeof fixtures)[keyof typeof fixtures];

/** 公開 API の代わりに、テストデータを返す fetch */
export const fakeFetch = (fixture: Fixture, playerList: { id: number; name: string }[] = []) => {
  const urls: string[] = [];
  const fetchFn: typeof fetch = async (input) => {
    const { pathname } = new URL(String(input));
    urls.push(pathname);
    const body = pathname.includes("/status/")
      ? fixture.status
      : pathname.includes("/game_member/")
        ? fixture.members
        : pathname.includes("/pitching_detail/")
          ? fixture.pitches
          : pathname.endsWith("/player/list")
            ? playerList
            : fixture.game;
    return Response.json(body);
  };
  return { fetchFn, urls };
};
