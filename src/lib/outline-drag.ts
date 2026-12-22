/** A row of the outline as it stood when a drag began, without the dragged section's own rows. */
export interface MeasuredRow {
  file: string;
  /** The section's line; null for the row with the file's name. */
  line: number | null;
  /** The section's level; 0 for the file's name. */
  level: number;
  /** From the top of the list, so it holds while the list scrolls. */
  top: number;
  height: number;
}

export interface SectionLanding {
  file: string;
  /** The section it lands next to; null at the end of the file. */
  target: { line: number; position: "before" | "after" } | null;
  /**
   * The row the slot stands above, counted in the measured rows; past the last
   * one it stands below them all. Null without a slot, over a file's name.
   */
  slot: number | null;
}

/**
 * Where a dragged section lands when let go at `y`; null leaves it where it is.
 * `own` is its place among the measured rows.
 *
 * It reads the rows as they stood before the drag, not as they are drawn: the
 * slot moves the rows under the pointer, and would make the answer jump.
 */
export function sectionLanding(
  rows: MeasuredRow[],
  source: { file: string; own: number },
  y: number,
): SectionLanding | null {
  const at = Math.max(
    0,
    rows.findLastIndex((row) => row.top <= y),
  );
  const row = rows[at];
  if (!row) return null;
  if (row.line === null)
    return row.file === source.file
      ? null
      : { file: row.file, target: null, slot: null };
  const position = y < row.top + row.height / 2 ? "before" : "after";
  let slot = at;
  if (position === "after") {
    // A section ends after its subsections.
    slot++;
    while (rows[slot]?.file === row.file && rows[slot].level > row.level) slot++;
  }
  if (row.file === source.file && slot === source.own) return null;
  return { file: row.file, target: { line: row.line, position }, slot };
}
