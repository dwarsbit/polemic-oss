import { JOBS, type Jobs } from "./jobs";

export interface Request {
  id: number;
  job: keyof Jobs;
  with: unknown[];
}
export type Response = { id: number; result: unknown } | { id: number; error: string };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<Request>) => void;
  postMessage: (message: Response) => void;
};

scope.onmessage = ({ data: { id, job, with: given } }) => {
  try {
    const run = JOBS[job] as (...all: unknown[]) => unknown;
    scope.postMessage({ id, result: run(...given) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
