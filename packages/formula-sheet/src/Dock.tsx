import { t } from "@scholarkit/i18n";
import { ChartSpline, Ellipsis, ListChecks, Pencil, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { typing } from "./field";
import { Tex } from "./Tex";

interface Key {
  /** For MathLive: #@ is what stands before, #0 what is selected and #? a place to fill in. */
  insert: string;
  show: string;
  name: () => string;
}

const KEYS: Key[] = [
  { insert: "\\frac{#@}{#?}", show: "\\frac{a}{b}", name: () => t("Fraction") },
  { insert: "\\sqrt{#0}", show: "\\sqrt{x}", name: () => t("Square root") },
  { insert: "#@^{#?}", show: "x^n", name: () => t("Power") },
  { insert: "\\int #0\\,dx", show: "\\int", name: () => t("Integral") },
  { insert: "\\sum_{n=#?}^{#?}#0", show: "\\sum", name: () => t("Sum") },
  { insert: "\\pi", show: "\\pi", name: () => t("Pi") },
  {
    insert: "\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}",
    show: "(\\,\\cdot\\,)",
    name: () => t("Matrix"),
  },
];
const MORE: Key[] = [
  {
    insert: "\\begin{cases}#?\\\\#?\\end{cases}",
    show: "\\{\\,",
    name: () => t("System of equations"),
  },
  {
    insert: "\\begin{cases}#?&#?\\\\#?&#?\\end{cases}",
    show: "\\{\\,\\cdot",
    name: () => t("Function in pieces"),
  },
  {
    insert: "\\int_{#?}^{#?}#0\\,dx",
    show: "\\int_a^b",
    name: () => t("Integral with bounds"),
  },
  {
    insert: "\\frac{d}{dx}\\left(#0\\right)",
    show: "\\frac{d}{dx}",
    name: () => t("Derivative"),
  },
  { insert: "\\lim_{x\\to #?}#0", show: "\\lim", name: () => t("Limit") },
  { insert: "\\left|#0\\right|", show: "|x|", name: () => t("Absolute value") },
  { insert: "\\sqrt[#?]{#0}", show: "\\sqrt[n]{x}", name: () => t("Root of a degree") },
  {
    insert: "\\log_{#?}\\left(#0\\right)",
    show: "\\log_a",
    name: () => t("Logarithm"),
  },
  { insert: "e^{#?}", show: "e^x", name: () => t("Exponential") },
  { insert: "#@_{#?}", show: "x_n", name: () => t("Subscript") },
  { insert: "\\infty", show: "\\infty", name: () => t("Infinity") },
  { insert: "\\le", show: "\\le", name: () => t("At most") },
  { insert: "\\ge", show: "\\ge", name: () => t("At least") },
  { insert: "\\alpha", show: "\\alpha", name: () => t("Alpha") },
  { insert: "\\beta", show: "\\beta", name: () => t("Beta") },
  { insert: "\\theta", show: "\\theta", name: () => t("Theta") },
  { insert: "\\lambda", show: "\\lambda", name: () => t("Lambda") },
];

/** The bar under the paper: what to add, and keys for what is hard to type. */
export function Dock({
  onFormula,
  onText,
  onPlot,
  onCheck,
}: {
  onFormula: () => void;
  onText: () => void;
  onPlot: () => void;
  onCheck: () => void;
}) {
  const [open, setOpen] = useState(false);
  const more = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!more.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  const key = (one: Key) => (
    <button
      key={one.insert}
      type="button"
      title={one.name()}
      aria-label={one.name()}
      // The field keeps the keyboard.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        if (typing.insert(one.insert)) return;
        onFormula();
        // The new line's field is there after this.
        setTimeout(() => typing.insert(one.insert), 60);
      }}
    >
      <Tex latex={one.show} />
    </button>
  );
  return (
    <div className="fs-dock" role="toolbar" aria-label={t("Add")}>
      <button type="button" className="fs-dock-add" onClick={onFormula}>
        <Plus aria-hidden />
        <span>{t("Formula")}</span>
      </button>
      <button type="button" className="fs-dock-add" onClick={onText}>
        <Pencil aria-hidden />
        <span>{t("Text")}</span>
      </button>
      <button type="button" className="fs-dock-add" onClick={onPlot}>
        <ChartSpline aria-hidden />
        <span>{t("Plot")}</span>
      </button>
      <button type="button" className="fs-dock-add" onClick={onCheck}>
        <ListChecks aria-hidden />
        <span>{t("Check my steps")}</span>
      </button>
      <hr />
      <div className="fs-keys">{KEYS.map(key)}</div>
      <div ref={more} className="fs-more">
        <button
          type="button"
          className="fs-icon"
          title={t("More keys")}
          aria-label={t("More keys")}
          aria-expanded={open}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setOpen(!open)}
        >
          <Ellipsis aria-hidden />
        </button>
        {open && <div className="fs-more-keys fs-keys">{MORE.map(key)}</div>}
      </div>
    </div>
  );
}
