import { isShown } from "@scholarkit/features";
import {
  serverThrough,
  useFormula,
  type FormulaHost,
} from "@scholarkit/formula-sheet/host";
import { isWeb } from "@/lib/target";
import { accountMath } from "@/lib/tauri";

/** Whether Formula is shown. */
export const hasFormula = __FORMULA__ && isShown("formula");

/** What can be done with an equation. Null while Formula is hidden. */
export const useFormulaHere: (
  host: FormulaHost,
) => ReturnType<typeof useFormula> | null =
  __FORMULA__ && hasFormula ? useFormula : () => null;

/** How Formula asks our server: the desktop app through its Rust side, which adds the token. */
export const formulaServer = (): FormulaHost["server"] =>
  __FORMULA__ && !isWeb
    ? serverThrough(async (_path, question) => {
        const { status, body } = await accountMath(JSON.stringify(question));
        return { status, body: JSON.stringify(body) };
      })
    : {};
