import { expect, it } from "vitest";
import { fetchGame, parseGameUrl } from "./api";
import { fakeFetch, fixtures } from "./testing";

const id = "11111111-1111-4111-8111-111111111111";

it("試合ページの URL か番号から gameId を取り出す", () => {
  expect(parseGameUrl(`https://example.com/game/${id}?x=1`)).toBe(id);
  expect(parseGameUrl(` ${id} `)).toBe(id);
  expect(parseGameUrl("https://example.com/")).toBeNull();
  expect(parseGameUrl("")).toBeNull();
});

it("全員が出場選手にいれば、選手の一覧は読まない", async () => {
  const { fetchFn, urls } = fakeFetch(fixtures.withoutPitches);
  expect(await fetchGame(id, fetchFn)).toMatchObject({ ok: true });
  expect(urls.some((u) => u.endsWith("/player/list"))).toBe(false);
});

it("出場選手にいない選手だけ、選手の一覧から名前を引く", async () => {
  const f = structuredClone(fixtures.withoutPitches);
  const missing = f.status.first_data[0]?.[0]?.player_id ?? 0;
  f.members = f.members.filter((m) => m.player_id !== missing);
  const { fetchFn } = fakeFetch(f, [
    { id: missing, name: "代打\r\nの人" },
    { id: 9999, name: "無関係" },
  ]);
  const result = await fetchGame(id, fetchFn);
  expect(result.ok && result.game.players[String(missing)]).toBe("代打の人");
  expect(result.ok && "9999" in result.game.players).toBe(false);
});

it("失敗の理由を分ける", async () => {
  const reply =
    (status: number): typeof fetch =>
    async () =>
      new Response("{}", { status });
  expect(await fetchGame(id, reply(404))).toMatchObject({ ok: false, reason: "not-found" });
  expect(await fetchGame(id, reply(500))).toMatchObject({ ok: false, reason: "unavailable" });
  expect(await fetchGame(id, reply(200))).toMatchObject({ ok: false, reason: "unexpected" });
  const broken: typeof fetch = async () => {
    throw new TypeError("fetch failed");
  };
  expect(await fetchGame(id, broken)).toMatchObject({ ok: false, reason: "unavailable" });
});
