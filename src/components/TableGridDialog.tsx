import { useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  ChevronDown,
  Columns3,
  Grid2x2,
  Rows3,
  TableCellsMerge,
  TableCellsSplit,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  BORDER_STYLES,
  borderLabel,
  detectBorders,
  setBorders,
} from "@/lib/table-borders";
import {
  deleteColumn,
  deleteRow,
  expandRange,
  insertColumn,
  insertRow,
  isMerged,
  layoutTable,
  mergeCells,
  pasteCells,
  serializeTable,
  setAlign,
  setCell,
  unmergeCell,
  type Align,
  type TableGrid,
} from "@/lib/table-grid";
import { cellsOnClipboard } from "@/lib/table-paste";
import { useDialogsStore, type TableGridRequest } from "@/store/dialogs";
import { cn } from "cn";
import { t } from "@scholarkit/i18n";

/** A rule line's name for the divider label (\toprule -> "toprule"). */
function ruleName(rule: string): string {
  return rule.replace(/^\\/, "").replace(/[[({].*$/, "");
}

/**
 * The table grid editor: a tabular's cells as a grid of inputs, merged
 * cells drawn across the places they cover. The toolbar acts on the
 * focused cell's row and column; Shift+click selects a range to merge;
 * Borders sets the table's lines. Enter moves down (adding a row at
 * the end); pasting tab-separated text (from a spreadsheet) fills cells
 * from the focused one. Cells hold LaTeX (a merged cell's text, without
 * its \multicolumn).
 */
export function TableGridDialog() {
  const request = useDialogsStore((s) => s.tableGrid);
  // A fresh editor (and state) per request.
  return request === null ? null : (
    <TableGridEditor key={nextKey(request)} request={request} />
  );
}

const requestKeys = new WeakMap<TableGridRequest, number>();
let keyCounter = 0;
function nextKey(request: TableGridRequest): number {
  let key = requestKeys.get(request);
  if (key === undefined) {
    key = ++keyCounter;
    requestKeys.set(request, key);
  }
  return key;
}

type Place = { row: number; col: number };

function TableGridEditor({ request }: { request: TableGridRequest }) {
  const setTableGrid = useDialogsStore((s) => s.setTableGrid);
  const [grid, setGrid] = useState<TableGrid>(request.grid);
  // The selection: the focused place and the corner Shift+click set.
  const [focus, setFocus] = useState<Place>({ row: 0, col: 0 });
  const [anchor, setAnchor] = useState<Place>({ row: 0, col: 0 });
  const cellRefs = useRef(new Map<string, HTMLInputElement>());
  // Focus to move to once the grid re-renders (after Enter or a paste).
  const pendingFocus = useRef<Place | null>(null);

  const layout = layoutTable(grid);
  const columns = layout.width;
  const row = Math.min(focus.row, grid.rows.length - 1);
  const col = Math.min(focus.col, columns - 1);
  const align = grid.columns[col]?.align ?? null;
  const range = expandRange(grid, {
    r0: Math.min(anchor.row, grid.rows.length - 1),
    c0: Math.min(anchor.col, columns - 1),
    r1: row,
    c1: col,
  });
  // More than the one (perhaps merged) cell at the focus.
  const own = layout.owner[row]?.[col];
  const several =
    own === undefined
      ? range.r0 !== range.r1 || range.c0 !== range.c1
      : range.r0 !== own.row ||
        range.c0 !== own.col ||
        range.r1 !== own.row + own.rows - 1 ||
        range.c1 !== own.col + own.cols - 1;
  const merged = isMerged(grid, row, col);
  const borders = detectBorders(grid);

  /** The input showing a place: the one of the cell that owns it. */
  const keyOf = (place: Place) => {
    const owner = layout.owner[place.row]?.[place.col];
    return owner === undefined
      ? `${place.row}:${place.col}`
      : `${owner.row}:${owner.col}`;
  };

  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    cellRefs.current.get(keyOf(target))?.focus();
  });

  const close = () => setTableGrid(null);
  const update = (next: TableGrid, nextFocus?: Place) => {
    setGrid(next);
    if (nextFocus !== undefined) {
      setFocus(nextFocus);
      setAnchor(nextFocus);
      pendingFocus.current = nextFocus;
    }
  };

  const onKeyDown = (event: React.KeyboardEvent, r: number, c: number) => {
    const owner = layout.owner[r]?.[c];
    const below = owner === undefined ? r + 1 : owner.row + owner.rows;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (below >= grid.rows.length)
        update(insertRow(grid, grid.rows.length), { row: grid.rows.length, col: c });
      else update(grid, { row: below, col: c });
    } else if (event.key === "ArrowDown" && below < grid.rows.length) {
      event.preventDefault();
      update(grid, { row: below, col: c });
    } else if (event.key === "ArrowUp" && r > 0) {
      event.preventDefault();
      update(grid, { row: r - 1, col: c });
    }
  };

  const onPaste = (event: React.ClipboardEvent, r: number, c: number) => {
    const cells = cellsOnClipboard(event.clipboardData);
    if (cells === null) return;
    event.preventDefault();
    update(pasteCells(grid, r, c, cells), { row: r, col: c });
  };

  const inRange = (r: number, c: number) =>
    r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1;

  const ruleRow = (rules: string[], key: string) =>
    rules.length > 0 && (
      <tr key={key} aria-hidden>
        <td colSpan={columns + 1} className="px-1 py-0.5">
          <div className="flex items-center gap-2 text-2xs text-muted-foreground">
            <div className="h-px flex-1 bg-border" />
            {rules.map(ruleName).join(" · ")}
            <div className="h-px flex-1 bg-border" />
          </div>
        </td>
      </tr>
    );

  const cell = (r: number, c: number) => {
    const owner = layout.owner[r][c];
    // A place a merged cell covers: drawn by that cell.
    if (owner !== undefined && (owner.row !== r || owner.col !== c)) return null;
    const key = `${r}:${c}`;
    const colAlign = grid.columns[c]?.align;
    return (
      <td
        key={c}
        colSpan={owner?.cols ?? 1}
        rowSpan={owner?.rows ?? 1}
        className="align-top"
        onMouseDown={(event) => {
          if (!event.shiftKey) return;
          // Shift+click extends the selection without moving focus.
          event.preventDefault();
          setFocus({ row: r, col: c });
        }}
      >
        <input
          ref={(el) => {
            if (el) cellRefs.current.set(key, el);
            else cellRefs.current.delete(key);
          }}
          aria-label={t("Row {row}, column {column}", { row: r + 1, column: c + 1 })}
          spellCheck={false}
          className={cn(
            "w-full min-w-24 rounded border bg-background px-1.5 py-1 font-mono outline-none focus:border-primary",
            (owner?.cols ?? 1) > 1 || colAlign === "c"
              ? "text-center"
              : colAlign === "r" && "text-right",
            several && inRange(r, c) && "border-tint-edge bg-tint-soft",
            owner === undefined && "border-dashed bg-muted",
          )}
          value={owner?.content ?? ""}
          onFocus={() => {
            setFocus({ row: r, col: c });
            setAnchor({ row: r, col: c });
          }}
          onChange={(e) => update(setCell(grid, r, c, e.target.value))}
          onKeyDown={(e) => onKeyDown(e, r, c)}
          onPaste={(e) => onPaste(e, r, c)}
        />
      </td>
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="flex max-h-[85vh] max-w-4xl flex-col">
        <DialogHeader>
          <DialogTitle>{t("Edit table")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-0.5 border-b pb-2">
          <ToolButton
            label={t("Insert row above")}
            onClick={() => update(insertRow(grid, row), { row, col })}
          >
            <ArrowUpToLine className="size-4" />
          </ToolButton>
          <ToolButton
            label={t("Insert row below")}
            onClick={() => update(insertRow(grid, row + 1), { row: row + 1, col })}
          >
            <ArrowDownToLine className="size-4" />
          </ToolButton>
          <ToolButton
            label={t("Delete row")}
            disabled={grid.rows.length <= 1}
            onClick={() =>
              update(deleteRow(grid, row), { row: Math.max(0, row - 1), col })
            }
          >
            <Rows3 className="size-4 text-destructive" />
          </ToolButton>
          <div className="mx-1 h-5 w-px bg-border" />
          <ToolButton
            label={t("Insert column left")}
            onClick={() => update(insertColumn(grid, col), { row, col })}
          >
            <ArrowLeftToLine className="size-4" />
          </ToolButton>
          <ToolButton
            label={t("Insert column right")}
            onClick={() => update(insertColumn(grid, col + 1), { row, col: col + 1 })}
          >
            <ArrowRightToLine className="size-4" />
          </ToolButton>
          <ToolButton
            label={t("Delete column")}
            disabled={columns <= 1}
            onClick={() =>
              update(deleteColumn(grid, col), { row, col: Math.max(0, col - 1) })
            }
          >
            <Columns3 className="size-4 text-destructive" />
          </ToolButton>
          <div className="mx-1 h-5 w-px bg-border" />
          {(
            [
              ["l", t("Align column left"), AlignLeft],
              ["c", t("Center column"), AlignCenter],
              ["r", t("Align column right"), AlignRight],
            ] as [Align, string, typeof AlignLeft][]
          ).map(([value, label, Icon]) => (
            <Button
              key={value}
              variant={align === value ? "secondary" : "ghost"}
              size="icon-sm"
              title={label}
              aria-label={label}
              aria-pressed={align === value}
              disabled={grid.columns[col] === undefined}
              onClick={() => update(setAlign(grid, col, value), { row, col })}
            >
              <Icon className="size-4" />
            </Button>
          ))}
          <div className="mx-1 h-5 w-px bg-border" />
          {merged && !several ? (
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5"
              onClick={() => update(unmergeCell(grid, row, col), { row, col })}
            >
              <TableCellsSplit className="size-4" />
              {t("Unmerge")}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5"
              title={t("Shift+click another cell to select a range")}
              disabled={!several}
              onClick={() =>
                update(mergeCells(grid, range), { row: range.r0, col: range.c0 })
              }
            >
              <TableCellsMerge className="size-4" />
              {t("Merge")}
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-1.5">
                <Grid2x2 className="size-4" />
                {t("Borders")}
                <ChevronDown className="size-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60">
              <DropdownMenuRadioGroup value={borders ?? ""}>
                {BORDER_STYLES.map((style) => (
                  <DropdownMenuRadioItem
                    key={style}
                    value={style}
                    onSelect={() => update(setBorders(grid, style), { row, col })}
                  >
                    {borderLabel(style)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <span className="ml-auto text-xs text-muted-foreground">
            {t("Row {row}, column {column}", { row: row + 1, column: col + 1 })}
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-separate border-spacing-0.5 text-xs">
            <thead>
              <tr>
                <th className="w-6" />
                {Array.from({ length: columns }, (_, c) => (
                  <th
                    key={c}
                    className={cn(
                      "px-1 pb-1 text-left font-mono font-normal text-muted-foreground",
                      c === col && "text-foreground",
                    )}
                    title={t("Column spec")}
                  >
                    {grid.columns[c]?.raw ?? "?"}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.rows.flatMap((_, r) => [
                ruleRow(grid.rules[r] ?? [], `rule-${r}`),
                <tr key={`row-${r}`}>
                  <td className="pr-1 text-right text-muted-foreground tabular-nums">
                    {r + 1}
                  </td>
                  {Array.from({ length: columns }, (_, c) => cell(r, c))}
                </tr>,
              ])}
              {ruleRow(grid.rules[grid.rows.length] ?? [], "rule-end")}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            "Cells are LaTeX. Enter moves down (and adds a row at the end); Shift+click selects cells to merge; paste cells copied from a spreadsheet to fill several at once.",
          )}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {t("Cancel")}
          </Button>
          <Button
            onClick={() => {
              request.onSave(serializeTable(grid));
              close();
            }}
          >
            {t("Save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A toolbar icon button. */
function ToolButton({
  label,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
