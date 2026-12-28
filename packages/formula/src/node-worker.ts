// The thread openThread (node.ts) starts on a server.

import { parentPort } from "node:worker_threads";
import { answerTo } from "./jobs.js";
import type { Request } from "./worker.js";

parentPort?.on("message", (request: Request) => {
  parentPort?.postMessage(answerTo(request));
});
