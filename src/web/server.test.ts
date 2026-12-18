import { afterEach, describe, expect, it, vi } from "vitest";
import { outputPath, request, ServerError } from "@/web/server";

afterEach(() => {
  vi.unstubAllGlobals();
});

function answer(response: Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => response),
  );
}

describe("request", () => {
  it("reads the API's JSON", async () => {
    answer(Response.json({ projects: [] }));
    await expect(request("/api/projects")).resolves.toEqual({ projects: [] });
  });

  it("refuses a web page in place of the API's answer", async () => {
    answer(
      new Response("<!doctype html><title>Polemic</title>", {
        headers: { "content-type": "text/html" },
      }),
    );
    const error = await request("/api/projects").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ServerError);
    expect((error as ServerError).code).toBe("unreadable");
    expect((error as ServerError).message).not.toMatch(/JSON/);
  });

  it("refuses JSON it can't parse", async () => {
    answer(new Response("{", { headers: { "content-type": "application/json" } }));
    await expect(request("/api/projects")).rejects.toMatchObject({
      code: "unreadable",
    });
  });
});

describe("outputPath", () => {
  it("fetches an output from this page's own host, whatever host the link names", () => {
    expect(
      outputPath("https://account.scholarkit.app/api/compile/outputs/abc123/log"),
    ).toBe("/api/compile/outputs/abc123/log");
    expect(outputPath("/api/compile/outputs/abc123/pdf")).toBe(
      "/api/compile/outputs/abc123/pdf",
    );
  });

  it("refuses a link that isn't to a compile output", () => {
    expect(outputPath("https://account.scholarkit.app/api/me")).toBeNull();
    expect(outputPath("https://elsewhere.example/")).toBeNull();
  });
});
