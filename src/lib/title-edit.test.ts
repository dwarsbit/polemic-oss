import { describe, expect, it } from "vitest";
import { editTitleText, titleFieldText } from "./title-edit";

const edit = (source: string, text: string, author: string | null = "LG") => {
  const result = editTitleText(source, text, author);
  return result.ok ? result.source : result.message;
};

describe("editing a title field", () => {
  it("suggests whole words, and only what changed", () => {
    expect(edit("Untitled Article", "Untitled Book")).toBe(
      "Untitled \\replaced[id=LG]{Book}{Article}",
    );
    expect(edit("A cat here", "A car here")).toBe("A \\replaced[id=LG]{car}{cat} here");
    expect(edit("Shade", "Shade in cities")).toBe("Shade\\added[id=LG]{ in cities}");
    expect(edit("", "New")).toBe("\\added[id=LG]{New}");
    expect(edit("Shade", "")).toBe("\\deleted[id=LG]{Shade}");
  });

  it("shows and extends an own suggestion", () => {
    const source = "Untitled \\replaced[id=LG]{Book}{Article}";
    expect(titleFieldText(source)).toBe("Untitled Book");
    expect(edit(source, "Untitled Book two")).toBe(
      "Untitled \\replaced[id=LG]{Book two}{Article}",
    );
    expect(edit(source, "Untitled Book")).toBe(source);
  });

  it("leaves others' suggestions alone in a direct edit", () => {
    const source = "Warm \\added[id=AN]{green }cities";
    expect(edit(source, "Warm green towns", null)).toBe(
      "Warm \\added[id=AN]{green }towns",
    );
    expect(edit(source, "Warm cities", null)).toBe("Warm cities");
  });

  it("refuses what can't be a suggestion", () => {
    expect(edit("Shade", "Shade % note")).toMatch(/Comments can't be suggested/);
  });
});
