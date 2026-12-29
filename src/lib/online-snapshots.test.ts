import { describe, expect, it } from "vitest";
import { onlineChanges, snapshotComment, snapshotDays } from "@/lib/online-snapshots";

describe("onlineChanges", () => {
  it("lists what differs between a snapshot and the project now", () => {
    const changes = onlineChanges(
      {
        files: [
          { path: "main.tex", text: "One.\nTwo.\n" },
          { path: "same.tex", text: "Same.\n" },
          { path: "gone.tex", text: "Gone.\n" },
          { path: ".polemic/comments/c1.json", text: "{}" },
        ],
        assets: [
          { path: "fig/a.png", hash: "aa", size: 1, type: "image/png" },
          { path: "fig/b.png", hash: "bb", size: 1, type: "image/png" },
        ],
      },
      [
        { path: "main.tex", kind: "text", text: "One.\nThree.\n" },
        { path: "same.tex", kind: "text", text: "Same.\n" },
        { path: "new.tex", kind: "text", text: "New.\n" },
        { path: ".polemic/comments/c2.json", kind: "text", text: "{}" },
        { path: "fig/a.png", kind: "asset", hash: "aa", size: 1, type: "image/png" },
        { path: "fig/b.png", kind: "asset", hash: "cc", size: 1, type: "image/png" },
      ],
    );
    expect(
      changes.map((c) => [c.path, c.status, c.addedLines, c.removedLines]),
    ).toEqual([
      ["fig/b.png", "modified", 0, 0],
      ["gone.tex", "removed", 0, 1],
      ["main.tex", "modified", 1, 1],
      ["new.tex", "added", 1, 0],
    ]);
    expect(changes.find((c) => c.path === "fig/b.png")).toMatchObject({
      before: null,
      after: null,
    });
  });

  it("says how a snapshot came to be, or its name", () => {
    expect(snapshotComment({ kind: "hourly" })).toBe("Automatic");
    expect(snapshotComment({ kind: "restore" })).toBe("Before a restore");
    expect(snapshotComment({ kind: "published" })).toBe("Published");
    expect(snapshotComment({ kind: "manual", name: null })).toBe("Taken by hand");
    expect(snapshotComment({ kind: "manual", name: "Sent" })).toBe("Sent");
  });
});

describe("snapshotDays", () => {
  it("puts snapshots under the reader's own days", () => {
    const now = new Date(2026, 11, 29, 12);
    const at = (...parts: [number, number, number, number]) => ({
      id: parts.join("-"),
      kind: "hourly" as const,
      size: 1,
      createdAt: new Date(...parts).toISOString(),
    });
    const days = snapshotDays(
      [
        at(2026, 11, 29, 11),
        at(2026, 11, 29, 0),
        at(2026, 11, 28, 23),
        at(2026, 11, 18, 14),
        at(2025, 11, 18, 14),
      ],
      now,
    );
    expect(days.map((d) => [d.day, d.snapshots.length])).toEqual([
      ["Today", 2],
      ["Yesterday", 1],
      ["December 18", 1],
      ["December 18, 2025", 1],
    ]);
  });
});
