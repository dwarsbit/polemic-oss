// Formula's engine for a server: the same jobs as in the browser, on threads that can be stopped.

import { Worker } from "node:worker_threads";
import type { Port } from "./host.js";
import type { Request, Response } from "./worker.js";

export { Desk, Stopped, TooLong, type Port } from "./host.js";
export type { Jobs } from "./jobs.js";
export {
  GOALS,
  startTex,
  type Exercise,
  type Goal,
  type LineMark,
  type MarkedWork,
  type WorkedOut,
} from "./mark.js";
export type { ReadProblem } from "./read.js";
export type { Versions } from "./vary.js";
export type { Slip } from "./verify.js";

/** Opens a thread for a Desk. It never keeps the server running, and `memory` (MB) is its most. */
export function openThread(memory = 256): Port {
  const thread = new Worker(new URL("./node-worker.js", import.meta.url), {
    name: "formula",
    resourceLimits: { maxOldGenerationSizeMb: memory },
  });
  thread.unref();
  const port: Port = {
    postMessage: (message: Request) => thread.postMessage(message),
    onmessage: null,
    onerror: null,
    terminate: () => void thread.terminate(),
  };
  thread.on("message", (data: Response) => port.onmessage?.({ data }));
  thread.on("error", (error) => port.onerror?.(error));
  return port;
}
