import { NoServer } from "@scholarkit/formula";
import { describe, expect, it, vi } from "vitest";
import { askServer } from "./server";
import { serverThrough } from "./use-formula";

const question = { task: { do: "solve" }, steps: false } as unknown as Parameters<
  ReturnType<typeof askServer>
>[0];

/** What a desktop app's window asks with, where Rust answers `status` and `body`. */
function through(status: number, body: unknown) {
  const post = vi.fn(async () => ({ status, body: JSON.stringify(body) }));
  return { post, ask: askServer(serverThrough(post).fetch) };
}

describe("our server through a desktop app", () => {
  it("sends the question as it is and keeps the answer", async () => {
    const { post, ask } = through(200, { value: 2 });
    expect(await ask(question)).toEqual({ value: 2 });
    expect(await ask(question)).toEqual({ value: 2 });
    expect(post.mock.calls).toEqual([["/api/math", question]]);
  });

  it("says when to sign in, and when the server is busy", async () => {
    await expect(through(401, null).ask(question)).rejects.toEqual(
      new NoServer("signIn"),
    );
    await expect(through(503, null).ask(question)).rejects.toEqual(
      new NoServer("busy"),
    );
  });

  it("knows nothing where the server doesn't answer math", async () => {
    expect(await through(404, { error: "math_disabled" }).ask(question)).toEqual({});
  });

  it("is offline when the request fails", async () => {
    const ask = askServer(
      serverThrough(() => Promise.reject(new Error("Could not reach the server.")))
        .fetch,
    );
    await expect(ask(question)).rejects.toMatchObject({ why: "offline" });
  });
});
