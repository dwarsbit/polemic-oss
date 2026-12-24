import { create } from "zustand";

/** The equation that Formula's card is open for. */
export interface OpenEquation {
  tex: string;
  /** The math before it in the file, in its order. */
  above: string[];
  /** Where it is in the window now; null when it is scrolled away. */
  place: () => { left: number; top: number; bottom: number } | null;
  /** Puts LaTeX on lines of its own under it, also after the card is gone. */
  insert: (latex: string) => void;
  /** Goes back to the text. */
  focus: () => void;
  /** An answer, written the way the equation is. */
  display: (latex: string) => string;
}

interface FormulaState {
  equation: OpenEquation | null;
  show: (equation: OpenEquation | null) => void;
}

/** Asks for the card from the editor; components/FormulaEditor shows it. */
export const useFormulaStore = create<FormulaState>((set) => ({
  equation: null,
  show: (equation) => set({ equation }),
}));
