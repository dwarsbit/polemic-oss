// What students ask, with the answers as the page shows them. Null is for the server: the engine
// in the browser can't do those.

import { readLine } from "./line.js";
import type { Ask } from "./model.js";
import { EMPTY } from "./scope.js";

export type Problem = [tex: string, ask: string | null, answer: string | null];

export const PROBLEMS: Problem[] = [
  ["x^2-5x+6=0", "solve x", "x=2\\quad\\text{or}\\quad x=3"],
  [
    "x^3-2x+1=0",
    "solve x",
    "x=\\frac{-1-\\sqrt{5}}{2}\\quad\\text{or}\\quad x=\\frac{\\sqrt{5}-1}{2}\\quad\\text{or}\\quad x=1",
  ],
  [
    "2\\sin(x)=1",
    "solve x",
    "x=\\frac{\\pi}{6}+2\\pi n\\quad\\text{or}\\quad x=\\frac{5\\pi}{6}+2\\pi n",
  ],
  ["e^{2x}-3e^x+2=0", "solve x", "x=0\\quad\\text{or}\\quad x=\\ln 2"],
  ["\\ln(x)+\\ln(x-1)=\\ln(2)", "solve x", "x=2"],
  ["\\sqrt{x+3}=x-3", "solve x", "x=6"],
  ["|x-2|=5", "solve x", "x=-3\\quad\\text{or}\\quad x=7"],
  [
    "ax^2+bx+c=0",
    "solve x",
    "x=\\frac{\\sqrt{b^{2}-4ac}-b}{2a}\\quad\\text{or}\\quad x=\\frac{-b-\\sqrt{b^{2}-4ac}}{2a}",
  ],
  ["x^5-x+1=0", "solve x", "x\\approx -1.1673"],
  ["\\cos(x)=x", "solve x", null],
  ["x^2-4>0", null, "x<-2\\quad\\text{or}\\quad x>2"],
  ["\\frac{x-1}{x+2}\\le 0", null, "-2<x\\leq 1"],
  ["x^2\\sin(x)", "derive x", "x^{2}\\cos x+2x\\sin x"],
  ["\\frac{\\ln(x)}{x}", "derive x", "\\frac{1-\\ln x}{x^{2}}"],
  ["e^{-x^2}", "derive x", "-2xe^{-x^{2}}"],
  [
    "\\arctan(\\sqrt{x})",
    "derive x",
    "\\frac{1}{2\\left(x^{\\frac{3}{2}}+\\sqrt{x}\\right)}",
  ],
  ["x^x", "derive x", "x^{x}+x^{x}\\ln x"],
  ["x e^{x}", "integrate x", "xe^{x}-e^{x}+C"],
  ["\\frac{1}{x^2+1}", "integrate x", "\\arctan x+C"],
  ["\\sin(x)^2", "integrate x", "\\frac{x}{2}-\\frac{\\sin\\left(2x\\right)}{4}+C"],
  [
    "\\frac{x}{(x+1)(x+2)}",
    "integrate x",
    "2\\ln\\left|x+2\\right|-\\ln\\left|x+1\\right|+C",
  ],
  ["\\sqrt{1-x^2}", "integrate x", "\\frac{x\\sqrt{1-x^{2}}+\\arcsin x}{2}+C"],
  ["\\ln(x)", "integrate x", "x\\ln x-x+C"],
  [
    "\\frac{1}{x^4+1}",
    "integrate x",
    "\\frac{\\sqrt{2}\\arctan\\left(\\frac{\\sqrt{2}\\left(2x-\\sqrt{2}\\right)}{2}\\right)}{4}+\\frac{\\sqrt{2}\\arctan\\left(\\frac{\\sqrt{2}\\left(2x+\\sqrt{2}\\right)}{2}\\right)}{4}-\\frac{\\sqrt{2}\\ln\\left(x^{2}-\\sqrt{2}x+1\\right)}{8}+\\frac{\\sqrt{2}\\ln\\left(x^{2}+\\sqrt{2}x+1\\right)}{8}+C",
  ],
  ["e^{-x^2}", "integrate x", "\\frac{\\sqrt{\\pi}\\operatorname{erf} x}{2}+C"],
  ["\\frac{1}{\\sin(x)}", "integrate x", null],
  ["\\sin(x)^2+\\cos(x)^2", "simplify", "1"],
  ["\\frac{x^2-1}{x-1}", "simplify", "x+1"],
  ["x^4-1", "factor", "\\left(x-1\\right)\\left(x+1\\right)\\left(x^{2}+1\\right)"],
  ["(a+b)^4", "expand", "a^{4}+b^{4}+4ba^{3}+4ab^{3}+6a^{2}b^{2}"],
  ["\\sqrt{8}+\\sqrt{2}", "simplify", "3\\sqrt{2}"],
  [
    "\\frac{1}{1-x}-\\frac{1}{1+x}",
    "simplify",
    "\\frac{2x}{\\left(x+1\\right)\\left(1-x\\right)}",
  ],
  ["\\lim_{x\\to 0} \\frac{\\sin(x)}{x}", null, "1"],
  ["\\lim_{x\\to 0} \\frac{1-\\cos(x)}{x^2}", null, "\\frac{1}{2}"],
  [
    "e^x\\cos(x)",
    "series x",
    "1+x-\\frac{x^{3}}{3}-\\frac{x^{4}}{6}-\\frac{x^{5}}{30}",
  ],
  ["\\sin(2x)=2\\sin(x)\\cos(x)", "equal", "true"],
  ["\\tan(x)+\\frac{1}{\\tan(x)}=\\frac{2}{\\sin(2x)}", "equal", "true"],
  ["(a+b)^2=a^2+b^2", "equal", "false"],
  ["\\frac{\\sin(x)}{1+\\cos(x)}=\\frac{1-\\cos(x)}{\\sin(x)}", "equal", "true"],
  ["\\sin(x)^4-\\cos(x)^4=1-2\\cos(x)^2", "equal", "true"],
  ["\\begin{cases}2x+3y=7\\\\x-y=1\\end{cases}", null, "x=2,\\; y=1"],
  [
    "\\begin{cases}x^2+y^2=25\\\\y=x+1\\end{cases}",
    null,
    "x=3,\\; y=4\\quad\\text{or}\\quad x=-4,\\; y=-3",
  ],
  [
    "\\begin{cases}x+y+z=6\\\\2x-y+z=3\\\\x+2y-z=2\\end{cases}",
    null,
    "x=1,\\; y=2,\\; z=3",
  ],
  ["\\begin{cases}x+y=1\\\\2x+2y=3\\end{cases}", null, "never"],
  ["\\begin{pmatrix}2&1\\\\1&3\\end{pmatrix}", "determinant", "5"],
  [
    "\\begin{pmatrix}2&1\\\\1&3\\end{pmatrix}",
    "inverse",
    "\\begin{pmatrix}\\frac{3}{5}&-\\frac{1}{5}\\\\-\\frac{1}{5}&\\frac{2}{5}\\end{pmatrix}",
  ],
  [
    "\\begin{pmatrix}2&1\\\\1&2\\end{pmatrix}",
    "eigenvalues",
    "\\lambda=1\\quad\\text{or}\\quad \\lambda=3",
  ],
  [
    "\\begin{pmatrix}2&0&1\\\\0&3&0\\\\1&0&2\\end{pmatrix}",
    "eigenvalues",
    "\\lambda=1\\quad\\text{or}\\quad \\lambda=3",
  ],
  [
    "\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}",
    "inverse",
    "\\begin{pmatrix}\\frac{d}{ad-bc}&-\\frac{b}{ad-bc}\\\\-\\frac{c}{ad-bc}&\\frac{a}{ad-bc}\\end{pmatrix}",
  ],
  [
    "\\begin{pmatrix}1&2&3\\\\4&5&6\\end{pmatrix}",
    "reduce",
    "\\begin{pmatrix}1&0&-1\\\\0&1&2\\end{pmatrix}",
  ],
  ["y'=ky", null, "y(x)=C_{1}e^{kx}"],
  ["y''+y=0", null, "y(x)=C_{2}\\sin x+C_{1}\\cos x"],
  ["y'+2y=x", null, "y(x)=\\frac{x}{2}+C_{1}e^{-2x}-\\frac{1}{4}"],
  ["y''-3y'+2y=e^x", null, "y(x)=C_{1}e^{2x}-xe^{x}+C_{2}e^{x}"],
  ["\\int_{0}^{1} x^2\\,dx", null, "\\frac{1}{3}"],
  ["\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx", null, "\\sqrt{\\pi}"],
  ["\\int_{1}^{e} \\frac{1}{x}\\,dx", null, "1"],
  ["\\int_{0}^{\\pi} \\sin(x)\\,dx", null, "2"],
  ["\\int_{0}^{\\infty} \\frac{\\sin(x)}{x}\\,dx", null, "\\frac{\\pi}{2}"],
  ["\\lim_{x\\to \\infty} (1+\\frac{1}{x})^x", null, "e"],
  ["\\lim_{x\\to \\infty} \\frac{x^2}{e^x}", null, "0"],
  ["\\lim_{x\\to 2} \\frac{x^2-4}{x-2}", null, "4"],
  ["\\lim_{x\\to 0^+} x\\ln(x)", null, "0"],
  ["\\sum_{n=1}^{\\infty} \\frac{1}{n^2}", null, "\\frac{\\pi^{2}}{6}"],
  ["\\sum_{n=1}^{m} n", null, "\\frac{m^{2}+m}{2}"],
  ["\\sum_{n=1}^{m} n^2", null, "\\frac{2m^{3}+3m^{2}+m}{6}"],
  ["\\sum_{n=0}^{\\infty} \\frac{1}{2^n}", null, "2"],
  ["\\cos(2x)=\\cos(x)", "solve x", "x=\\frac{2\\pi n}{3}"],
  ["\\tan(x)=1", "solve x", "x=\\frac{\\pi}{4}+\\pi n"],
  ["2^x=10", "solve x", "x=\\frac{\\ln 10}{\\ln 2}"],
  [
    "x^4-5x^2+4=0",
    "solve x",
    "x=-2\\quad\\text{or}\\quad x=-1\\quad\\text{or}\\quad x=1\\quad\\text{or}\\quad x=2",
  ],
  [
    "\\frac{1}{x}+\\frac{1}{x+1}=1",
    "solve x",
    "x=\\frac{1-\\sqrt{5}}{2}\\quad\\text{or}\\quad x=\\frac{1+\\sqrt{5}}{2}",
  ],
  ["\\log_{10}(x)=3", "solve x", "x=1000"],
  ["x^2+1=0", "solve x", "x=i\\quad\\text{or}\\quad x=-i"],
  ["(x-1)^2=(x-1)^2", "solve x", "always"],
  ["x e^x=1", "solve x", null],
  [
    "\\frac{x^2+1}{x^3-x}",
    "integrate x",
    "\\ln\\left(\\frac{\\left|x-1\\right|\\left|x+1\\right|}{\\left|x\\right|}\\right)+C",
  ],
  ["e^x\\sin(x)", "integrate x", "\\frac{e^{x}\\left(\\sin x-\\cos x\\right)}{2}+C"],
  ["\\tan(x)", "integrate x", "\\ln\\left|\\sec x\\right|+C"],
  ["x^2\\ln(x)", "integrate x", "\\frac{x^{3}\\ln x}{3}-\\frac{x^{3}}{9}+C"],
  ["\\frac{1}{\\sqrt{4-x^2}}", "integrate x", "\\arcsin\\left(\\frac{x}{2}\\right)+C"],
  ["\\cos(x)^3", "integrate x", "\\sin x-\\frac{\\sin^{3} x}{3}+C"],
  ["\\frac{1}{x\\ln(x)}", "integrate x", "\\ln\\left|\\ln x\\right|+C"],
  [
    "\\sqrt{x^2+1}",
    "integrate x",
    "\\frac{x\\sqrt{x^{2}+1}+\\operatorname{arsinh} x}{2}+C",
  ],
  ["\\frac{1}{1+e^x}", "integrate x", "\\ln\\left(\\frac{e^{x}}{e^{x}+1}\\right)+C"],
  ["\\frac{\\ln(x)}{x^2}", "integrate x", "\\frac{-\\ln x-1}{x}+C"],
  [
    "x\\sqrt{x+1}",
    "integrate x",
    "\\frac{2\\left(x+1\\right)^{\\frac{5}{2}}}{5}-\\frac{2\\left(x+1\\right)^{\\frac{3}{2}}}{3}+C",
  ],
  [
    "\\frac{1}{x^2+2x+5}",
    "integrate x",
    "\\frac{\\arctan\\left(\\frac{x+1}{2}\\right)}{2}+C",
  ],
  ["\\sin(3x)\\cos(2x)", "integrate x", null],
  ["\\arctan(x)", "integrate x", "x\\arctan x-\\frac{\\ln\\left(x^{2}+1\\right)}{2}+C"],
  ["\\frac{1}{\\cos(x)}", "integrate x", null],
  [
    "\\frac{x^3}{x^2+1}",
    "integrate x",
    "\\frac{x^{2}}{2}-\\frac{\\ln\\left(x^{2}+1\\right)}{2}+C",
  ],
];

/** What the page would work out for a line and what is asked of it. */
export const taskOf = (tex: string, asked: string | null = null) => {
  const [what, name] = asked?.split(" ") ?? [];
  const ask = what ? ({ do: what, ...(name ? { name } : {}) } as Ask) : null;
  const line = readLine(tex, EMPTY, ask);
  if (line.kind !== "task") throw new Error(`${tex}: ${JSON.stringify(line)}`);
  return line.task;
};
