/**
 * The body of a table read as rows: cells split at `&`, rows at `\\`,
 * and the rules between them kept where they stood.
 */

/** Rule commands that sit between rows. */
const RULE_RE =
  /^(?:\\(?:hline|toprule|midrule|bottomrule|endhead|endfirsthead|endfoot|endlastfoot)\b|\\(?:cline|cmidrule|addlinespace|specialrule)\b(?:\([^)]*\))?(?:\[[^\]]*\])?(?:\{[^}]*\})*|%[^\n]*)/;

/** Split text on `sep` at brace depth 0, skipping escaped characters. */
export function splitTop(text: string, isSep: (at: number) => number): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "%") {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    if (depth === 0) {
      const len = isSep(i);
      if (len > 0) {
        parts.push(text.slice(start, i));
        start = i + len;
        i += len - 1;
        continue;
      }
    }
    if (ch === "\\") i++;
  }
  parts.push(text.slice(start));
  return parts;
}

/** The \\ (with an optional [skip]) or \tabularnewline at `at`. */
export function rowEndAt(text: string, at: number): string | null {
  return (
    /^(\\\\\*?(?:\s*\[[^\]]*\])?|\\tabularnewline\b)/.exec(
      text.slice(at, at + 40),
    )?.[0] ?? null
  );
}

export interface TableRows {
  rows: string[][];
  rowEnds: string[];
  /** Rule lines before each row, and after the last one. */
  rules: string[][];
}

/** Read the rows of a table's body. */
export function readRows(body: string): TableRows {
  const ends: string[] = [];
  const segments = splitTop(body, (i) => {
    const end = rowEndAt(body, i);
    if (end === null) return 0;
    ends.push(end);
    return end.length;
  });
  const rows: string[][] = [];
  const rowEnds: string[] = [];
  const rules: string[][] = [];
  let pending: string[] = [];
  segments.forEach((segment, index) => {
    let rest = segment;
    for (;;) {
      rest = rest.replace(/^\s+/, "");
      const rule = RULE_RE.exec(rest);
      if (rule === null) break;
      pending.push(rule[0].trim());
      rest = rest.slice(rule[0].length);
    }
    const content = rest.trim();
    const isLast = index === segments.length - 1;
    if (content.length === 0 && (isLast || index >= ends.length)) return;
    rows.push(
      splitTop(content, (i) => (content[i] === "&" ? 1 : 0)).map((c) => c.trim()),
    );
    rowEnds.push(index < ends.length ? ends[index] : "");
    rules.push(pending);
    pending = [];
  });
  rules.push(pending);
  return { rows, rowEnds, rules };
}
