import { describe, expect, it } from "vitest";
import { reciprocalRankFusion } from "../src/lib/search-index";
describe("hybrid rank fusion", () => {
  it("combines ranking without trusting provider-specific scores or duplicate IDs", () => {
    expect(
      reciprocalRankFusion(
        [
          ["exact", "shared", "shared"],
          ["shared", "semantic"],
        ],
        3,
      ),
    ).toEqual(["shared", "exact", "semantic"]);
  });
  it("handles empty input and limits", () => {
    expect(reciprocalRankFusion([[], []], 10)).toEqual([]);
    expect(reciprocalRankFusion([["a", "b"]], 1)).toEqual(["a"]);
  });
});
