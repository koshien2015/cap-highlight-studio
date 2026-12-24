import { expect, it } from "vitest";
import { countAfter } from "./count";

it("空振りとファウルを数え、ファウルは2ストライクで止まる", () => {
  expect(countAfter({ ball: 0, strike: 0 }, ["swing", "foul", "foul", "ball"])).toEqual({
    ball: 1,
    strike: 2,
  });
});
it("途中のカウントから数え、ボークと打球は数えない", () => {
  expect(countAfter({ ball: 3, strike: 1 }, ["balk", "called", "inPlay"])).toEqual({
    ball: 3,
    strike: 2,
  });
});
it("上限で止めない", () => {
  expect(countAfter({ ball: 3, strike: 2 }, ["ball", "swing"])).toEqual({ ball: 4, strike: 3 });
});
