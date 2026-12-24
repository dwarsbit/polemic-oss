import {
  createSolver,
  NoServer,
  type AskServer,
  type Solver,
} from "@scholarkit/formula";

/** Most answers of the server that are kept. */
const MOST_KEPT = 200;

/** Asks our server what the browser couldn't work out, and keeps what it answered. */
export function askServer(
  send: typeof fetch = (...given) => fetch(...given),
  at = "",
): AskServer {
  const kept = new Map<string, Awaited<ReturnType<AskServer>>>();
  return async (question, signal) => {
    const body = JSON.stringify(question);
    const known = kept.get(body);
    if (known) return known;
    let response: Response;
    try {
      response = await send(`${at}/api/math`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        credentials: "include",
        signal,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new NoServer("offline");
    }
    if (response.status === 401) throw new NoServer("signIn");
    // The server is there but doesn't do this: the same as nobody knowing.
    if (response.status === 404) return {};
    if (!response.ok) throw new NoServer("busy");
    const answer: Awaited<ReturnType<AskServer>> = await response.json();
    const [oldest] = kept.keys();
    if (kept.size >= MOST_KEPT && oldest !== undefined) kept.delete(oldest);
    kept.set(body, answer);
    return answer;
  };
}

let shared: Solver | null = null;
/** One solver for the whole page: its workers hold the engine, which is large. */
export const sharedSolver = (server: AskServer | null = askServer()): Solver =>
  (shared ??= createSolver(server));
