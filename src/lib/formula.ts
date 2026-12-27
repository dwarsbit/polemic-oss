import {
  serverThrough,
  useFormula,
  type FormulaHost,
} from "@scholarkit/formula-sheet/host";
import { isWeb } from "@/lib/target";
import { accountMath } from "@/lib/tauri";

/** Whether Formula is on: vite.config.ts says when. While it is off, a build has none of it. */
export const hasFormula = __FORMULA__;

/** What can be done with an equation. Null while Formula is hidden: vite.config.ts says when. */
export const useFormulaHere: (
  host: FormulaHost,
) => ReturnType<typeof useFormula> | null = __FORMULA__ ? useFormula : () => null;

/** How Formula asks our server: the desktop app through its Rust side, which adds the token. */
export const formulaServer = (): FormulaHost["server"] =>
  __FORMULA__ && !isWeb
    ? serverThrough(async (_path, question) => {
        const { status, body } = await accountMath(JSON.stringify(question));
        return { status, body: JSON.stringify(body) };
      })
    : {};
