// Runs the jobs in workers from the page, and stops one that takes too long.

import type { Jobs } from "./jobs.js";
import type { Request, Response } from "./worker.js";

type Result<J extends keyof Jobs> = ReturnType<Jobs[J]>;

/** What a page needs of a worker, so a test can do without one. */
export interface Port {
  postMessage: (message: Request) => void;
  onmessage: ((event: { data: Response }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate: () => void;
}

export class TooLong extends Error {}
export class Stopped extends Error {}

interface Waiting {
  request: Request;
  limit: number;
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
}

/** One worker that does its jobs one after the other. */
export class Desk {
  private port: Port | null = null;
  private queue: Waiting[] = [];
  private now: Waiting | null = null;
  private clock: ReturnType<typeof setTimeout> | undefined;
  private next = 1;
  /** The first job also loads the engine, which can take long on a slow line. */
  private warm = false;
  private stopped = false;

  constructor(
    private readonly open: () => Port,
    /** The least time a job gets that loads the engine too: the very first, and after a stop. */
    private readonly loading: { first: number; again: number } = {
      first: 30_000,
      again: 0,
    },
  ) {}

  /** How many jobs are waiting or being done. */
  get busy(): number {
    return this.queue.length + (this.now ? 1 : 0);
  }

  run<J extends keyof Jobs>(
    job: J,
    given: Parameters<Jobs[J]>,
    { limit = 4000, signal }: { limit?: number; signal?: AbortSignal } = {},
  ): Promise<Result<J>> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new Stopped());
      const one: Waiting = {
        request: { id: this.next++, job, with: given },
        limit,
        resolve: resolve as (result: unknown) => void,
        reject,
      };
      signal?.addEventListener("abort", () => this.stop(one), { once: true });
      this.queue.push(one);
      this.step();
    });
  }

  private step() {
    if (this.now || this.queue.length === 0) return;
    const one = this.queue.shift()!;
    this.now = one;
    if (!this.port) {
      this.port = this.open();
      this.port.onmessage = ({ data }) => this.answer(data);
      this.port.onerror = () => this.drop(new Error("The worker failed"));
    }
    this.clock = setTimeout(
      () => this.drop(new TooLong()),
      this.warm
        ? one.limit
        : Math.max(one.limit, this.stopped ? this.loading.again : this.loading.first),
    );
    this.port.postMessage(one.request);
  }

  private answer(data: Response) {
    const one = this.now;
    if (!one || one.request.id !== data.id) return;
    this.warm = true;
    clearTimeout(this.clock);
    this.now = null;
    if ("error" in data) one.reject(new Error(data.error));
    else one.resolve(data.result);
    this.step();
  }

  /** Ends the worker with the job it is stuck on. The next job gets a new one. */
  private drop(error: Error) {
    clearTimeout(this.clock);
    this.port?.terminate();
    this.port = null;
    this.stopped = true;
    if (this.loading.again) this.warm = false;
    const one = this.now;
    this.now = null;
    one?.reject(error);
    this.step();
  }

  private stop(one: Waiting) {
    if (this.now === one) return this.drop(new Stopped());
    const at = this.queue.indexOf(one);
    if (at < 0) return;
    this.queue.splice(at, 1);
    one.reject(new Stopped());
  }
}

export const openWorker = (): Port =>
  new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
    name: "formula",
  }) as unknown as Port;
