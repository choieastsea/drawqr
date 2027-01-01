import { concepts, createQr, toSvg } from "drawqr";
import { describe, expect, it } from "vitest";
import { decoders, rasterise } from "../src/index.js";

describe.each(Object.entries(decoders))("decoder %s", (_name, decode) => {
  it("reads a plain symbol", async () => {
    const { drawing } = await createQr({ data: "plain symbol", concept: concepts.bars, seed: 1 });
    expect(await decode(rasterise(toSvg(drawing), 300))).toBe("plain symbol");
  });

  it("reads bytes that are not text without changing them", async () => {
    const { drawing } = await createQr({ data: "한글 ✓", concept: concepts.bars, seed: 1 });
    expect(await decode(rasterise(toSvg(drawing), 300))).toBe("한글 ✓");
  });

  it("returns null when there is no symbol", async () => {
    const blank = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>';
    expect(await decode(rasterise(blank, 300))).toBeNull();
  });
});
