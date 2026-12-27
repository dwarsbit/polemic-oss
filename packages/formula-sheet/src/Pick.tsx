import { showMenu, type MenuItem } from "@scholarkit/menu";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** How many colors the CSS has: --fs-1 to --fs-6. */
const COLORS = 6;
export const colorOf = (curve: number): string => `var(--fs-${(curve % COLORS) + 1})`;

/** The piece of line, or the dot, that says which one it is about. */
export const ColorSign = ({ at, dot }: { at: number; dot?: boolean }) => (
  <i
    className="fs-line-sign"
    data-dot={dot || undefined}
    style={{ background: colorOf(at) }}
  />
);

/** A button that shows what is chosen, with a menu of what else there is. */
export function Pick({
  label,
  entries,
  children,
}: {
  label: string;
  entries: MenuItem[];
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="fs-button"
      aria-haspopup="menu"
      aria-label={label}
      onClick={(event) => {
        const { left, bottom } = event.currentTarget.getBoundingClientRect();
        showMenu({ x: left, y: bottom + 4, entries });
      }}
    >
      {children}
      <ChevronDown aria-hidden />
    </button>
  );
}
