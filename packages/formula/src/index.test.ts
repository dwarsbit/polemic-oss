import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("doesn't load the engine with the page", () => {
  const seen = new Set<string>();
  const visit = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const text = readFileSync(new URL(`${name}.ts`, import.meta.url), "utf8");
    for (const [, from] of text.matchAll(
      /^(?:import|export)(?! type)[^;]*? from "([^"]+)";/gm,
    )) {
      expect(from, `${name}.ts`).not.toContain("compute-engine");
      if (from.startsWith("./")) visit(from.slice(2).replace(/\.js$/, ""));
    }
  };
  visit("index");
  expect(seen.size).toBeGreaterThan(10);
});
