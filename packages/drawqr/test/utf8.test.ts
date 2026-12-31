import { describe, expect, it } from "vitest";
import { utf8 } from "../src/utf8.js";

describe("utf8", () => {
  it("agrees with TextEncoder on every length of sequence", () => {
    for (const text of ["", "abc", "é", "한글", "𝄞🎉", "a\ud800b", "\udc00", "mixed 한 🎉 é"]) {
      expect(utf8(text), JSON.stringify(text)).toEqual(new TextEncoder().encode(text));
    }
  });
});
