// The letters of Times and Symbol, the fonts that every reader of PDF has.

/** The widths of Times, in thousandths of its size. */
const WIDTHS: Record<string, number> = Object.fromEntries(
  "0500 1500 2500 3500 4500 5500 6500 7500 8500 9500 !333 #500 $500 %833 &778 '180 (333 )333 *500 +564 ,250 -333 .250 /278 :278 ;278 <564 =564 >564 ?444 @921 A722 B667 C667 D722 E611 F556 G722 H722 I333 J389 K722 L611 M889 N722 O722 P556 Q722 R667 S556 T611 U722 V722 W944 X722 Y722 Z611 [333 ]333 _500 a444 b500 c444 d500 e444 f333 g500 h500 i278 j278 k500 l278 m778 n500 o500 p500 q500 r333 s389 t278 u500 v500 w722 x500 y500 z444 °400 ²300 ³300"
    .split(" ")
    .map((own) => [own[0], Number(own.slice(1)) / 1000]),
);

/** The Symbol font's codes and widths, for what Times lacks. */
const SYMBOL: Record<string, [code: number, width: number]> = {
  "−": [0x2d, 0.549],
  π: [0x70, 0.549],
  α: [0x61, 0.631],
  β: [0x62, 0.549],
  γ: [0x67, 0.411],
  δ: [0x64, 0.494],
  ε: [0x65, 0.439],
  θ: [0x71, 0.521],
  λ: [0x6c, 0.549],
  μ: [0x6d, 0.576],
  ρ: [0x72, 0.549],
  σ: [0x73, 0.603],
  τ: [0x74, 0.439],
  φ: [0x6a, 0.603],
  ω: [0x77, 0.686],
  Δ: [0x44, 0.612],
  Σ: [0x53, 0.592],
  Ω: [0x57, 0.768],
};

/** Where WinAnsi differs from Unicode. */
const CODES: Record<string, number> = {
  "–": 0x96,
  "—": 0x97,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "…": 0x85,
  "€": 0x80,
  "‰": 0x89,
};

/** How wide text is in Times, in parts of its size. */
export const wideOf = (text: string): number =>
  [...text].reduce((sum, char) => sum + charOf(char).width, 0);

export function charOf(char: string): { code: number; symbol: boolean; width: number } {
  const symbol = SYMBOL[char];
  if (symbol) return { code: symbol[0], symbol: true, width: symbol[1] };
  const code = CODES[char] ?? char.codePointAt(0)!;
  const known = (code >= 0x20 && code < 0x7f) || (code > 0x7f && code < 0x100);
  // Outside what the fonts have, a question mark, as an old printer would.
  return {
    code: known ? code : 63,
    symbol: false,
    width: char === " " ? 0.25 : (WIDTHS[char] ?? 0.5),
  };
}
