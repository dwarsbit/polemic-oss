// Exact numbers: fractions of whole numbers of any size.

/** Above/below, with below over 0 and nothing left to cancel. */
export type Exact = [above: bigint, below: bigint];

export function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}

export function exact(above: bigint, below = 1n): Exact {
  const shared = gcd(above, below) || 1n;
  const sign = below < 0n ? -1n : 1n;
  return [(sign * above) / shared, (sign * below) / shared];
}

export const plus = (a: Exact, b: Exact): Exact =>
  exact(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
export const times = (a: Exact, b: Exact): Exact => exact(a[0] * b[0], a[1] * b[1]);

/** The most digits, in hexadecimal, that are worth working with. */
const LONGEST = 1200;
const lengthOf = (value: bigint): number => value.toString(16).length;
export const isShort = (value: Exact): boolean =>
  value.every((one) => lengthOf(one) <= LONGEST);

/** The fraction someone wrote as a decimal. Null past the digits that a number holds. */
export function exactOf(value: number): Exact | null {
  if (!isKept(value)) return null;
  const [, sign, whole, digits = "", power = "0"] =
    /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value)) ?? [];
  if (whole === undefined) return null;
  const by = Number(power) - digits.length;
  if (Math.abs(by) > 400) return null;
  const above = BigInt(`${sign}${whole}${digits}`);
  return by < 0 ? exact(above, 10n ** BigInt(-by)) : exact(above * 10n ** BigInt(by));
}

/** Whether a number is still what was written: past 15 digits the rest is lost. */
export function isKept(value: number): boolean {
  if (Number.isInteger(value)) return Number.isSafeInteger(value);
  const digits = String(value)
    .replace(/e.*$/, "")
    .replace(/[-.]/g, "")
    .replace(/^0+/, "");
  return digits.length <= 15;
}

/** The nearest ordinary number: Infinity or 0 where it doesn't reach. */
export function toNumber([above, below]: Exact): number {
  const [a, b] = [Number(above), Number(below)];
  if (Number.isFinite(a) && Number.isFinite(b)) return a / b;
  // 14 hexadecimal digits hold all that a number does.
  const cut = (value: bigint): [number, number] => {
    const by = Math.max(0, lengthOf(value < 0n ? -value : value) - 15);
    return [Number(value >> BigInt(4 * by)), by];
  };
  const [[p, m], [q, n]] = [cut(above), cut(below)];
  return (p / q) * 16 ** (m - n);
}
