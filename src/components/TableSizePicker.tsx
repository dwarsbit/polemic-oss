import { useState } from "react";
import { cn } from "cn";
import { t } from "@scholarkit/i18n";

const COLUMNS = 8;
const ROWS = 8;

/** A grid to pick a new table's size: hover to size, click to insert. */
export function TableSizePicker({
  onPick,
}: {
  onPick: (columns: number, rows: number) => void;
}) {
  const [size, setSize] = useState<{ columns: number; rows: number }>({
    columns: 3,
    rows: 3,
  });
  return (
    <div className="p-1" onMouseLeave={() => setSize({ columns: 3, rows: 3 })}>
      <div
        className="grid grid-cols-8 gap-[3px]"
        role="grid"
        aria-label={t("Table size")}
      >
        {Array.from({ length: COLUMNS * ROWS }, (_, i) => {
          const row = Math.floor(i / COLUMNS) + 1;
          const column = (i % COLUMNS) + 1;
          const on = row <= size.rows && column <= size.columns;
          return (
            <button
              key={i}
              type="button"
              data-start={column === 3 && row === 3 ? "" : undefined}
              aria-label={t("{columns} × {rows} table", { columns: column, rows: row })}
              className={cn(
                "size-4 rounded-[3px] border outline-none focus-visible:ring-2 focus-visible:ring-tint",
                on ? "border-tint bg-tint-soft" : "bg-background",
              )}
              onMouseEnter={() => setSize({ columns: column, rows: row })}
              onFocus={() => setSize({ columns: column, rows: row })}
              onClick={() => onPick(column, row)}
            />
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-xs">
        <span className="tabular-nums">
          {t("{columns} columns × {rows} rows", size)}
        </span>
        <span className="text-2xs text-muted-foreground">{t("Click to insert")}</span>
      </div>
    </div>
  );
}
