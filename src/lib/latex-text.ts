/**
 * Plain text as LaTeX. The characters LaTeX treats specially are
 * escaped, and the signs pdfLaTeX has no letter for become commands: a
 * typed minus sign (U+2212) otherwise stops the compile, and in some
 * documents drops out of the PDF, so that −3.5 reads 3.5.
 */

const SPECIAL: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
  "&": "\\&",
  "%": "\\%",
  $: "\\$",
  "#": "\\#",
  _: "\\_",
  "{": "\\{",
  "}": "\\}",
};

/** Signs that need math mode. */
const SIGNS: Record<string, string> = {
  "−": "-",
  "±": "\\pm",
  "∓": "\\mp",
  "×": "\\times",
  "÷": "\\div",
  "·": "\\cdot",
  "⋅": "\\cdot",
  "<": "<",
  ">": ">",
  "≤": "\\leq",
  "≥": "\\geq",
  "⩽": "\\leq",
  "⩾": "\\geq",
  "≠": "\\neq",
  "≈": "\\approx",
  "≡": "\\equiv",
  "∼": "\\sim",
  "∞": "\\infty",
  "→": "\\rightarrow",
  "←": "\\leftarrow",
  "↔": "\\leftrightarrow",
  "↑": "\\uparrow",
  "↓": "\\downarrow",
  "⇒": "\\Rightarrow",
  "∆": "\\Delta",
  "∑": "\\sum",
  "√": "\\surd",
  "∂": "\\partial",
  "∈": "\\in",
  "∅": "\\emptyset",
  "∪": "\\cup",
  "∩": "\\cap",
  "°": "^\\circ",
  "✓": "\\checkmark",
  "✔": "\\checkmark",
  "✗": "\\times",
  "✘": "\\times",
};

const GREEK: Record<string, string> = {
  α: "\\alpha",
  β: "\\beta",
  γ: "\\gamma",
  δ: "\\delta",
  ε: "\\varepsilon",
  ζ: "\\zeta",
  η: "\\eta",
  θ: "\\theta",
  ι: "\\iota",
  κ: "\\kappa",
  λ: "\\lambda",
  μ: "\\mu",
  ν: "\\nu",
  ξ: "\\xi",
  π: "\\pi",
  ρ: "\\rho",
  σ: "\\sigma",
  τ: "\\tau",
  υ: "\\upsilon",
  φ: "\\varphi",
  χ: "\\chi",
  ψ: "\\psi",
  ω: "\\omega",
  Γ: "\\Gamma",
  Δ: "\\Delta",
  Θ: "\\Theta",
  Λ: "\\Lambda",
  Ξ: "\\Xi",
  Π: "\\Pi",
  Σ: "\\Sigma",
  Φ: "\\Phi",
  Ψ: "\\Psi",
  Ω: "\\Omega",
};

const CHARACTERS = new Map(
  Object.entries(SIGNS)
    .reverse()
    .map(([sign, command]) => [command, sign]),
);

/** The sign a formula is, when it is only that: `\pm` is ±. */
export function signOf(formula: string): string | null {
  return CHARACTERS.get(formula.trim()) ?? null;
}

/** Signs next to each other share one pair of dollars. A Greek letter
 *  on its own is a sign; in a word it is text. */
const SIGN_RUN = new RegExp(
  `(?:[${Object.keys(SIGNS).join("")}]|(?<!\\p{Script=Greek})[${Object.keys(GREEK).join("")}](?!\\p{Script=Greek}))+`,
  "gu",
);

/** Plain text as LaTeX. */
export function escapeLatex(text: string): string {
  return text
    .replace(/[\\~^&%$#_{}]/g, (character) => SPECIAL[character])
    .replace(
      SIGN_RUN,
      (run) => `$${Array.from(run, (sign) => SIGNS[sign] ?? GREEK[sign]).join("")}$`,
    );
}

/** The LaTeX of a cell: a [ or * that starts a row would belong to the
 *  \\ before it, so it goes in braces. */
export function guardCell(latex: string): string {
  return latex.replace(/^[[*]/, "{$&}");
}

/** A table cell's plain text as LaTeX, on one line. */
export function escapeCell(text: string): string {
  return guardCell(escapeLatex(text.replace(/\s+/g, " ").trim()));
}

/** Whether a cell holds a number as papers write them: 1,204, −3.5 ±
 *  0.4, <0.01, 0.03*, 45%. */
export function looksNumeric(text: string): boolean {
  return /^[-−–+<>≤≥=~≈(]*\s*(\d[\d.,\s]*|[.,]\d+)([eE][-+]?\d+)?\s*(%|\*{1,3}|[a-z])?\)?(\s*[±(]\s*[-−]?[\d.,]+\s*%?\)?)?$/.test(
    text.trim(),
  );
}

/** Whether a column's values are numbers, empty ones and dashes aside. */
export function allNumeric(values: string[]): boolean {
  const filled = values.filter((value) => !/^\s*[-–—]?\s*$/.test(value));
  return filled.length > 0 && filled.every(looksNumeric);
}
