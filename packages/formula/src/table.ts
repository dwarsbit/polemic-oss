// The measured points of a plot, as they were typed.

import type { Point } from "@scholarkit/plots";
import { numberIn } from "./numbers.js";
import { MOST_ROWS, type Table } from "./model.js";

/** The rows that hold two numbers. */
export const pointsOf = ({ rows }: Table): Point[] =>
  rows.flatMap((row): Point[] => {
    const [x, y] = row.map(numberIn);
    return x === null || y === null ? [] : [{ x, y }];
  });

/**
 * Two columns from a spreadsheet, a text file or a web page: with tabs, semicolons or spaces
 * between them, or commas. Null when it is one value for one cell.
 */
export function rowsIn(text: string): Table["rows"] | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  // 88,0 and 77,6 under each other are one column, and no pairs.
  const isColumn = lines.every((line) => !/\s/.test(line) && numberIn(line) !== null);
  const rows = lines.map((line) => {
    if (isColumn) return [line];
    const cells = [/\t/, /;/, /,\s+/, /\s+/, /,/]
      .map((sign) => line.split(sign).map((cell) => cell.trim()))
      .find((all) => all.length > 1);
    return (cells ?? [line]).filter(Boolean).slice(0, 2);
  });
  if (rows.length === 0 || (rows.length === 1 && rows[0].length < 2)) return null;
  return rows
    .map(([x = "", y = ""]): [string, string] => [x, y])
    .filter(
      // The names above the columns.
      (row, n) => n > 0 || row.some((cell) => numberIn(cell) !== null),
    )
    .slice(0, MOST_ROWS);
}
