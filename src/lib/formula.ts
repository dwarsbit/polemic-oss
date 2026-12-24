import { useFormula, type FormulaHost } from "@scholarkit/formula-sheet/host";

/** Whether Formula is on: vite.config.ts says when. While it is off, a build has none of it. */
export const hasFormula = __FORMULA__;

/** What can be done with an equation. Null while Formula is hidden. */
export const useFormulaHere: (
  host: FormulaHost,
) => ReturnType<typeof useFormula> | null = __FORMULA__ ? useFormula : () => null;
