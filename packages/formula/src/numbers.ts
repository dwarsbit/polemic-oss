// Numbers as people type them in a small field: 1,5 or 2π or −3/4.

const TYPED = /^([+-]?)(\d*\.?\d*(?:e[+-]?\d+)?)\*?(π?)(?:\/(\d+\.?\d*))?$/i;

/** The number, or null when it isn't one. */
export function numberIn(text: string): number | null {
  const plain = text
    .replace(/\s/g, "")
    .replaceAll("−", "-")
    .replace(",", ".")
    .replace(/\\?pi/i, "π");
  const found = TYPED.exec(plain);
  if (!found) return null;
  const [, sign, digits, pi, below] = found;
  if (!digits && !pi) return null;
  const size =
    ((digits ? Number(digits) : 1) * (pi ? Math.PI : 1)) / (below ? Number(below) : 1);
  return Number.isFinite(size) ? (sign === "-" ? -size : size) : null;
}

/** The number for such a field: 2π rather than 6.283185307. */
export function numberText(value: number, digits = 10): string {
  for (const below of [1, 2, 3, 4, 6]) {
    const above = Math.round((value / Math.PI) * below);
    if (above === 0 || Math.abs(above) > 100) continue;
    if (Math.abs(value - (above * Math.PI) / below) > 1e-9 * Math.abs(value)) continue;
    const size = Math.abs(above) === 1 ? "" : Math.abs(above);
    return `${above < 0 ? "−" : ""}${size}π${below === 1 ? "" : `/${below}`}`;
  }
  return String(Number(value.toPrecision(digits))).replace("-", "−");
}
