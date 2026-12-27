import { extractProse, sourceRange } from "@/lib/prose";

const SIGNS: Record<string, string> = {
  times: "×",
  pm: "±",
  geq: "≥",
  ge: "≥",
  leq: "≤",
  le: "≤",
  approx: "≈",
  rightarrow: "→",
  to: "→",
};

/** Simple math as it is read, such as `n = 1{,}200`; nothing for a citation or a reference. */
function mathWords(source: string): string {
  const inside = /^(?:\$\$?|\\[([])([^]*?)(?:\$\$?|\\[)\]])$/.exec(source)?.[1];
  if (inside === undefined) return "";
  return inside
    .replace(/\\(?:text|textit|mathrm|mathit|operatorname)\s*\{([^{}]*)\}/g, "$1")
    .replace(/\{([.,])\}/g, "$1")
    .replace(/\\([a-zA-Z]+)/g, (all, name: string) => SIGNS[name] ?? all)
    .replace(/\\[,;:! ]|~/g, " ")
    .replace(/\\([%&#_$])/g, "$1")
    .trim();
}

/** What a LaTeX source says, for the assistant to draw: its text and its numbers, no markup. */
export function readableText(source: string): string {
  const blocks = extractProse(source).map((block) => {
    let text = "";
    let at = 0;
    for (const { from, to } of block.placeholders) {
      const range = sourceRange(block, from, to);
      text +=
        block.text.slice(at, from) + mathWords(source.slice(range.from, range.to));
      at = to;
    }
    // Where a citation was, two spaces or one before a full stop are left.
    return (text + block.text.slice(at)).replace(/[ \t]+(?=[ \t.,;:])/g, "").trim();
  });
  return blocks.filter(Boolean).join("\n\n") || source.trim();
}
