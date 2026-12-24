import { Runner, type Results, type Sheet, type Solver } from "@scholarkit/formula";
import { useEffect, useRef, useState } from "react";

const NONE: Results = new Map();

/** The answers to a sheet, kept up with while it changes. */
export function useResults(
  sheet: Sheet,
  solver: Solver,
): { results: Results; retry: () => void } {
  const [results, setResults] = useState(NONE);
  const runner = useRef<Runner | null>(null);
  useEffect(() => {
    const own = new Runner(solver, setResults);
    runner.current = own;
    return () => own.close();
  }, [solver]);
  useEffect(() => runner.current?.update(sheet), [sheet, solver]);
  const [retry] = useState(() => () => runner.current?.retry());
  return { results, retry };
}
