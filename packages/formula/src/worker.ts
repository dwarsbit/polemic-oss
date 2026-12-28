import { answerTo, type Jobs } from "./jobs.js";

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

scope.onmessage = ({ data }) => scope.postMessage(answerTo(data));
