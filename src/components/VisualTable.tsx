import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BetweenHorizontalStart,
  BetweenVerticalStart,
  Captions,
  Check,
  ChevronDown,
  Code2,
  Grid2x2,
  MoveHorizontal,
  TableCellsMerge,
  TableCellsSplit,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CELL_GAP,
  ColumnGrip,
  drawnShare,
  TableProblemNote,
  useContentSize,
  useDocumentSetup,
  WidthMenuItems,
  type ColumnDrag,
} from "@/components/TableWidths";
import {
  BORDER_STYLES,
  borderLabel,
  detectBorders,
  setBorders,
  tablePackages,
  type BorderStyle,
} from "@/lib/table-borders";
import {
  addCaption,
  findCaption,
  findLabel,
  removeCaption,
  replaceTable,
  setCaptionText,
  tableIn,
  tableSize,
  type TableSize,
} from "@/lib/table-float";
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
  type CellRange,
  type PlacedCell,
  type TableGrid,
} from "@/lib/table-grid";
import { parseCell } from "@/lib/table-cells";
import { readColumn, wraps } from "@/lib/table-columns";
import {
  clearColumnWidth,
  isPageWide,
  MAX_SHARE,
  MIN_SHARE,
  setColumnShare,
  settleWidths,
} from "@/lib/table-width";
import { cellsOnClipboard, LATEX_CELLS } from "@/lib/table-paste";
import { usePreviewStore } from "@/store/preview";
import { renderCellHtml } from "@/lib/table-render";
import { cn } from "cn";
import { t, tn } from "@scholarkit/i18n";

type Place = { row: number; col: number };

export interface VisualTableProps {
  /** The float's whole source (`\begin{table}…\end{table}`). */
  src: string;
  readOnly: boolean;
  /** Start with the first cell in edit (a table just inserted). */
  autoFocus?: boolean;
  /** Replace the float's source (one change in the document). */
  onChange: (src: string) => void;
  /** Packages the table's LaTeX now needs. */
  onPackages: (packages: string[]) => void;
  /** Leave the table for the text before or after it. */
  onExit: (side: "before" | "after") => void;
  onUndo: () => void;
  onRedo: () => void;
  onDelete: () => void;
  /** A table that was just pasted: says so, with a way to the table
   *  without formatting and to the plain text, where they differ. */
  pasted?: {
    rows: number;
    columns: number;
    onUnformatted?: () => void;
    onPlain?: () => void;
  };
}

/** Lines between rows, as the Visual face draws them. */
function lineKind(
  rule: string,
): { width: "thick" | "thin"; cols: [number, number] | null } | null {
  const m =
    /^\\(toprule|bottomrule|midrule|hline|cline|cmidrule)\b(?:\([^)]*\))?(?:\{(\d+)-(\d+)\})?/.exec(
      rule,
    );
  if (m === null) return null;
  const width = m[1] === "toprule" || m[1] === "bottomrule" ? "thick" : "thin";
  const cols: [number, number] | null =
    m[2] !== undefined ? [Number(m[2]) - 1, Number(m[3]) - 1] : null;
  return { width, cols };
}

/** The strongest line drawn above (or, with rules after the last row,
 *  below) a cell spanning columns `c0`…`c1`. */
function lineOver(rules: string[], c0: number, c1: number): "thick" | "thin" | null {
  let best: "thick" | "thin" | null = null;
  for (const rule of rules) {
    const line = lineKind(rule);
    if (line === null) continue;
    if (line.cols !== null && (line.cols[1] < c0 || line.cols[0] > c1)) continue;
    if (line.width === "thick") return "thick";
    best = "thin";
  }
  return best;
}

/** A small drawing of each border style, for the Borders menu. */
function BorderGlyph({ style }: { style: BorderStyle }) {
  const h = (y: number, w = 1) => (
    <line x1="2" x2="18" y1={y} y2={y} strokeWidth={w} stroke="currentColor" />
  );
  const v = (x: number) => (
    <line x1={x} x2={x} y1="3" y2="15" strokeWidth={1} stroke="currentColor" />
  );
  return (
    <svg
      viewBox="0 0 20 18"
      aria-hidden
      className="h-[18px] w-5 shrink-0 text-muted-foreground"
    >
      <rect x="2" y="3" width="16" height="12" fill="currentColor" opacity="0.08" />
      {style === "booktabs" && (
        <>
          {h(3, 1.6)}
          {h(7)}
          {h(15, 1.6)}
        </>
      )}
      {(style === "rows" || style === "all") && (
        <>
          {h(3)}
          {h(7)}
          {h(11)}
          {h(15)}
        </>
      )}
      {style === "all" && (
        <>
          {v(2)}
          {v(7.5)}
          {v(12.5)}
          {v(18)}
        </>
      )}
      {style === "none" && (
        <rect
          x="2.5"
          y="3.5"
          width="15"
          height="11"
          fill="none"
          stroke="currentColor"
          strokeDasharray="1.5 1.5"
          opacity="0.6"
        />
      )}
    </svg>
  );
}

function ToolButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep focus in the cell being edited.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex h-7 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
        active && "bg-accent text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function MenuButton({ label, children }: { label: string; children: ReactNode }) {
  return (
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        title={label}
        aria-label={label}
        className="flex h-7 items-center gap-0.5 rounded-md px-1.5 text-muted-foreground hover:bg-accent hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
      >
        {children}
        <ChevronDown className="size-3" />
      </button>
    </DropdownMenuTrigger>
  );
}

/**
 * A table float in the Visual face, edited where it stands: click a
 * cell to type its LaTeX, Tab and Enter to move, Shift+click or drag to
 * select a range, and a toolbar above for the caption, borders,
 * alignment, merging, rows, columns and the float's LaTeX. Every change
 * rewrites the float's source, so undo, sync and track changes see an
 * ordinary edit.
 */
export function VisualTable(props: VisualTableProps) {
  const { src, readOnly } = props;
  const table = tableIn(src);
  const grid = table?.grid ?? null;
  const layout = grid === null ? null : layoutTable(grid);

  // The cell being typed in (the anchor) and the far corner of the range.
  const [anchor, setAnchor] = useState<Place | null>(
    props.autoFocus && !readOnly ? { row: 0, col: 0 } : null,
  );
  const [focus, setFocus] = useState<Place | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [raw, setRaw] = useState<string | null>(null);
  const [captionFocus, setCaptionFocus] = useState(false);
  const dragging = useRef(false);
  const written = useRef(src);
  const frame = useRef<HTMLDivElement>(null);
  const caretAtEnd = useRef(false);
  // The pasted notice stays until the next click, key or change.
  const [notice, setNotice] = useState(props.pasted !== undefined);
  const noticeRef = useRef<HTMLDivElement>(null);
  const pastedSrc = useRef(src);

  const active = anchor !== null && layout !== null ? ownerAt(layout, anchor) : null;
  const corner = focus ?? anchor;
  const range: CellRange | null =
    grid !== null && anchor !== null && corner !== null
      ? expandRange(grid, {
          r0: anchor.row,
          c0: anchor.col,
          r1: corner.row,
          c1: corner.col,
        })
      : null;
  const several =
    range !== null &&
    active !== null &&
    (range.r0 !== active.row ||
      range.c0 !== active.col ||
      range.r1 !== active.row + active.rows - 1 ||
      range.c1 !== active.col + active.cols - 1);
  const open = !readOnly && (anchor !== null || captionFocus);

  // Widths: the room there is, and the column edge being dragged.
  const [frameEl, setFrameEl] = useState<HTMLElement | null>(null);
  const [tableEl, setTableEl] = useState<HTMLTableElement | null>(null);
  const room = useContentSize(frameEl).width - (readOnly ? 0 : HANDLE_GAP);
  const tableHeight = useContentSize(tableEl).height;
  const [drag, setDrag] = useState<ColumnDrag | null>(null);
  const setup = useDocumentSetup(open);
  const problem = usePreviewStore((s) => s.tables.find((table) => table.src === src));

  // The source changed elsewhere (undo, a co-author): the cell shows it.
  useEffect(() => {
    if (src === written.current) return;
    written.current = src;
    setDraft(null);
  }, [src]);

  useEffect(() => {
    if (!notice) return;
    const dismiss = (event: Event) => {
      const target = event.target as Element | null;
      if (target !== null && noticeRef.current?.contains(target)) return;
      setNotice(false);
    };
    document.addEventListener("mousedown", dismiss, true);
    document.addEventListener("keydown", dismiss, true);
    return () => {
      document.removeEventListener("mousedown", dismiss, true);
      document.removeEventListener("keydown", dismiss, true);
    };
  }, [notice]);
  useEffect(() => {
    if (src !== pastedSrc.current) setNotice(false);
  }, [src]);

  // A click outside the table (and outside its menus) closes it.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target === null || frame.current?.contains(target)) return;
      if (target.closest("[data-radix-popper-content-wrapper]")) return;
      setAnchor(null);
      setFocus(null);
      setDraft(null);
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [open]);

  if (grid === null || layout === null || table === null) return null;

  const caption = findCaption(src);
  const label = findLabel(src);
  const borders = detectBorders(grid);

  const write = (next: TableGrid, place?: Place | null) => {
    writeSrc(replaceTable(src, table.from, table.to, serializeTable(next)));
    if (place !== undefined) moveTo(place, next);
  };

  const writeSrc = (nextSrc: string) => {
    written.current = nextSrc;
    props.onChange(nextSrc);
    const packages = tablePackages(nextSrc);
    if (packages.length > 0) props.onPackages(packages);
  };

  // While an edge is dragged the table shows the width it would get.
  const shown = drag?.moved ? setColumnShare(grid, drag.col, drag.share) : grid;
  const pageWide = isPageWide(shown);

  const startDrag = (col: number, x: number, grip: HTMLElement) => {
    const cell = grip.closest("td")!.getBoundingClientRect();
    const tableLeft = tableEl!.getBoundingClientRect().left;
    const frameLeft = tableEl!.parentElement!.getBoundingClientRect().left;
    setDrag({
      col,
      startX: x,
      startWidth: cell.width,
      left:
        tableLeft -
        frameLeft -
        parseFloat(getComputedStyle(tableEl!.parentElement!).paddingLeft) +
        tableEl!.parentElement!.scrollLeft,
      share: (cell.width - CELL_GAP) / room,
      moved: false,
    });
  };

  const moveDrag = (x: number) => {
    if (drag === null) return;
    if (!drag.moved && Math.abs(x - drag.startX) < 3) return;
    const width = drag.startWidth + x - drag.startX - CELL_GAP;
    const share = Math.round((width / room) * 100) / 100;
    setDrag({
      ...drag,
      share: Math.min(MAX_SHARE, Math.max(MIN_SHARE, share)),
      moved: true,
    });
  };

  const endDrag = (cancelled: boolean) => {
    if (drag?.moved && !cancelled) write(shown);
    setDrag(null);
  };

  /** The width of a column that has one of its own, in pixels. */
  const columnRoom = (col: number): number | undefined => {
    const share = drawnShare(shown.columns[col]?.raw ?? "");
    return share === null ? undefined : Math.round(share * room + CELL_GAP);
  };

  /** How a column shares a table that is as wide as the page's text: X
   *  columns take what the others leave. */
  const columnStyle = (col: number): CSSProperties | undefined => {
    if (!pageWide || shown.columns[col] === undefined) return undefined;
    const sharing = shown.columns.map(
      (column) => readColumn(column.raw).width?.kind === "rest",
    );
    if (!sharing[col]) return { width: 1 };
    return { width: `${100 / sharing.filter(Boolean).length}%` };
  };

  function moveTo(place: Place | null, current: TableGrid = grid!) {
    setFocus(null);
    setDraft(null);
    if (place === null) {
      setAnchor(null);
      return;
    }
    const owner = ownerAt(layoutTable(current), place);
    setAnchor(owner === null ? place : { row: owner.row, col: owner.col });
  }

  const typed = (value: string) => {
    if (active === null) return;
    const text = value.replace(/\n/g, " ");
    setDraft(text);
    write(setCell(grid, active.row, active.col, text));
  };

  /** The cell after (or before) the active one, in reading order. */
  const step = (dir: 1 | -1): Place | null => {
    if (active === null) return null;
    const order = layout.cells.flat().filter((p) => !p.covered);
    const at = order.indexOf(active);
    return order[at + dir] ?? null;
  };

  const clearRange = () => {
    if (range === null) return;
    let next = grid;
    for (let r = range.r0; r <= range.r1; r++) {
      for (let c = range.c0; c <= range.c1; c++) next = setCell(next, r, c, "");
    }
    write(next);
  };

  const onKeyDown = (event: React.KeyboardEvent<CellField>) => {
    if (active === null) return;
    const input = event.currentTarget;
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) props.onRedo();
      else props.onUndo();
      return;
    }
    if (mod && event.key.toLowerCase() === "y") {
      event.preventDefault();
      props.onRedo();
      return;
    }
    switch (event.key) {
      case "Tab": {
        event.preventDefault();
        const next = step(event.shiftKey ? -1 : 1);
        if (next !== null) moveTo({ row: next.row, col: next.col });
        else if (!event.shiftKey)
          write(insertRow(grid, grid.rows.length), { row: grid.rows.length, col: 0 });
        return;
      }
      case "Enter": {
        event.preventDefault();
        const below = active.row + active.rows;
        if (below < grid.rows.length) moveTo({ row: below, col: active.col });
        else write(insertRow(grid, grid.rows.length), { row: below, col: active.col });
        return;
      }
      case "ArrowDown": {
        // Through the lines of a cell that wraps first.
        if (input instanceof HTMLTextAreaElement && !atEnd(input)) return;
        event.preventDefault();
        const below = active.row + active.rows;
        if (below < grid.rows.length) moveTo({ row: below, col: active.col });
        else {
          moveTo(null);
          props.onExit("after");
        }
        return;
      }
      case "ArrowUp": {
        if (input instanceof HTMLTextAreaElement && input.selectionStart > 0) return;
        event.preventDefault();
        if (active.row > 0) moveTo({ row: active.row - 1, col: active.col });
        else {
          moveTo(null);
          props.onExit("before");
        }
        return;
      }
      case "ArrowLeft":
      case "ArrowRight": {
        const left = event.key === "ArrowLeft";
        const atEdge = left
          ? input.selectionStart === 0 && input.selectionEnd === 0
          : input.selectionStart === input.value.length;
        if (!atEdge || event.shiftKey) return;
        const next = step(left ? -1 : 1);
        if (next === null) return;
        event.preventDefault();
        caretAtEnd.current = left;
        moveTo({ row: next.row, col: next.col });
        return;
      }
      case "Escape":
        event.preventDefault();
        moveTo(null);
        props.onExit("after");
        return;
      case "Backspace":
      case "Delete":
        if (several) {
          event.preventDefault();
          clearRange();
        }
        return;
    }
  };

  const onCopy = (event: React.ClipboardEvent) => {
    if (!several || range === null) return;
    event.preventDefault();
    const lines: string[] = [];
    for (let r = range.r0; r <= range.r1; r++) {
      const cells: string[] = [];
      for (let c = range.c0; c <= range.c1; c++) {
        const owner = layout.owner[r][c];
        cells.push(
          owner !== undefined && owner.row === r && owner.col === c
            ? owner.content
            : "",
        );
      }
      lines.push(cells.join("\t"));
    }
    event.clipboardData.setData("text/plain", lines.join("\n"));
    event.clipboardData.setData(LATEX_CELLS, lines.join("\n"));
  };

  const onPaste = (event: React.ClipboardEvent) => {
    if (active === null) return;
    const cells = cellsOnClipboard(event.clipboardData);
    if (cells === null) return;
    event.preventDefault();
    write(pasteCells(grid, active.row, active.col, cells), {
      row: active.row,
      col: active.col,
    });
  };

  const select = (place: Place, extend: boolean) => {
    if (readOnly) return;
    if (extend && anchor !== null) {
      setFocus(place);
      return;
    }
    moveTo(place);
  };

  const selectRows = (r0: number, r1: number) => {
    setDraft(null);
    setAnchor({ row: r0, col: 0 });
    setFocus({ row: r1, col: layout.width - 1 });
  };

  const selectColumns = (c0: number, c1: number) => {
    setDraft(null);
    setAnchor({ row: 0, col: c0 });
    setFocus({ row: grid.rows.length - 1, col: c1 });
  };

  const inRange = (p: PlacedCell) =>
    range !== null &&
    p.row >= range.r0 &&
    p.row + p.rows - 1 <= range.r1 &&
    p.col >= range.c0 &&
    p.col + p.cols - 1 <= range.c1;

  /** Alignment of the cell's text: a merged cell's own, else its column's. */
  const alignOf = (p: PlacedCell): Align | null => {
    const spec = parseCell(grid.rows[p.row][p.index]).colSpec;
    if (spec !== null) {
      const letter = /[lcr]/.exec(spec.replace(/[|@!<>]\{[^}]*\}/g, ""))?.[0];
      return (letter as Align | undefined) ?? "c";
    }
    return grid.columns[p.col]?.align ?? null;
  };

  const r0 = range?.r0 ?? 0;
  const r1 = range?.r1 ?? 0;
  const c0 = range?.c0 ?? 0;
  const c1 = range?.c1 ?? 0;
  const columnAlign = anchor === null ? null : (grid.columns[c0]?.align ?? null);

  const forColumns = (fn: (g: TableGrid, c: number) => TableGrid) => {
    let next = grid;
    for (let c = c0; c <= c1; c++) next = fn(next, c);
    return next;
  };

  const toolbar = open && (
    <div
      className="@container pointer-events-none absolute inset-x-0 -top-10 z-10 flex justify-center"
      contentEditable={false}
      role="toolbar"
      aria-label={t("Table")}
    >
      <div className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-lg border bg-popover p-0.5 text-popover-foreground shadow-md">
        <ToolButton
          label={caption === null ? t("Add a caption") : t("Remove the caption")}
          active={caption !== null}
          onClick={() =>
            writeSrc(caption === null ? addCaption(src) : removeCaption(src))
          }
        >
          <Captions className="size-4" />
          <span className="hidden text-foreground @lg:inline">{t("Caption")}</span>
        </ToolButton>
        <div className="mx-0.5 h-5 w-px bg-border" />
        <DropdownMenu modal={false}>
          <MenuButton label={t("Borders")}>
            <Grid2x2 className="size-4" />
          </MenuButton>
          <DropdownMenuContent align="start" className="w-72">
            <DropdownMenuRadioGroup value={borders ?? ""}>
              {BORDER_STYLES.map((style) => (
                <DropdownMenuRadioItem
                  key={style}
                  value={style}
                  onSelect={() => write(setBorders(grid, style))}
                >
                  <BorderGlyph style={style} />
                  {borderLabel(style)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu modal={false}>
          <MenuButton label={t("Alignment")}>
            {columnAlign === "c" ? (
              <AlignCenter className="size-4" />
            ) : columnAlign === "r" ? (
              <AlignRight className="size-4" />
            ) : (
              <AlignLeft className="size-4" />
            )}
          </MenuButton>
          <DropdownMenuContent align="start">
            <DropdownMenuRadioGroup value={columnAlign ?? ""}>
              {(
                [
                  ["l", t("Align left"), AlignLeft],
                  ["c", t("Center"), AlignCenter],
                  ["r", t("Align right"), AlignRight],
                ] as [Align, string, typeof AlignLeft][]
              ).map(([value, text, Icon]) => (
                <DropdownMenuRadioItem
                  key={value}
                  value={value}
                  disabled={anchor === null}
                  onSelect={() => write(forColumns((g, c) => setAlign(g, c, value)))}
                >
                  <Icon className="size-4" />
                  {text}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu modal={false}>
          <MenuButton label={t("Width")}>
            <MoveHorizontal className="size-4" />
            <span className="hidden px-0.5 text-xs text-foreground @lg:inline">
              {t("Width")}
            </span>
          </MenuButton>
          <DropdownMenuContent align="start" className="w-64">
            <WidthMenuItems src={src} grid={grid} setup={setup} onChange={writeSrc} />
          </DropdownMenuContent>
        </DropdownMenu>
        {active !== null && isMerged(grid, active.row, active.col) && !several ? (
          <ToolButton
            label={t("Unmerge")}
            onClick={() =>
              write(unmergeCell(grid, active.row, active.col), {
                row: active.row,
                col: active.col,
              })
            }
          >
            <TableCellsSplit className="size-4" />
            <span className="hidden text-foreground @lg:inline">{t("Unmerge")}</span>
          </ToolButton>
        ) : (
          <ToolButton
            label={
              several ? t("Merge") : t("Select cells to merge: Shift+click or drag")
            }
            disabled={!several}
            onClick={() =>
              range !== null && write(mergeCells(grid, range), { row: r0, col: c0 })
            }
          >
            <TableCellsMerge className="size-4" />
            <span className="hidden text-foreground @lg:inline">{t("Merge")}</span>
          </ToolButton>
        )}
        <div className="mx-0.5 h-5 w-px bg-border" />
        <DropdownMenu modal={false}>
          <MenuButton label={t("Insert row")}>
            <BetweenHorizontalStart className="size-4" />
          </MenuButton>
          <DropdownMenuContent align="start">
            <DropdownMenuItem
              disabled={anchor === null}
              onSelect={() => write(insertRow(grid, r0), { row: r0, col: c0 })}
            >
              {t("Insert row above")}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={anchor === null}
              onSelect={() => write(insertRow(grid, r1 + 1), { row: r1 + 1, col: c0 })}
            >
              {t("Insert row below")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu modal={false}>
          <MenuButton label={t("Insert column")}>
            <BetweenVerticalStart className="size-4" />
          </MenuButton>
          <DropdownMenuContent align="start">
            <DropdownMenuItem
              disabled={anchor === null}
              onSelect={() => write(insertColumn(grid, c0), { row: r0, col: c0 })}
            >
              {t("Insert column left")}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={anchor === null}
              onSelect={() =>
                write(insertColumn(grid, c1 + 1), { row: r0, col: c1 + 1 })
              }
            >
              {t("Insert column right")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu modal={false}>
          <MenuButton label={t("Delete")}>
            <Trash2 className="size-4" />
          </MenuButton>
          <DropdownMenuContent align="start">
            <DropdownMenuItem
              disabled={anchor === null || r1 - r0 + 1 >= grid.rows.length}
              onSelect={() => {
                let next = grid;
                for (let r = r1; r >= r0; r--) next = deleteRow(next, r);
                write(next, { row: Math.min(r0, next.rows.length - 1), col: c0 });
              }}
            >
              {r1 > r0 ? t("Delete rows") : t("Delete row")}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={anchor === null || c1 - c0 + 1 >= layout.width}
              onSelect={() => {
                let next = grid;
                for (let c = c1; c >= c0; c--) next = deleteColumn(next, c);
                next = settleWidths(next);
                write(next, {
                  row: r0,
                  col: Math.max(0, Math.min(c0, layoutTable(next).width - 1)),
                });
              }}
            >
              {c1 > c0 ? t("Delete columns") : t("Delete column")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={props.onDelete}>
              {t("Delete table")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="mx-0.5 h-5 w-px bg-border" />
        <ToolButton
          label={t("Edit the table's LaTeX")}
          onClick={() => {
            moveTo(null);
            setRaw(src);
          }}
        >
          <Code2 className="size-4" />
          {/* eslint-disable-next-line scholarkit/no-literal-text -- a name, the same in every language */}
          <span className="text-foreground">LaTeX</span>
        </ToolButton>
      </div>
    </div>
  );

  if (raw !== null) {
    return (
      <div className="vis-table-block" contentEditable={false}>
        <textarea
          className="vis-raw-edit block w-full resize-y font-mono"
          autoFocus
          spellCheck={false}
          rows={Math.min(24, raw.split("\n").length + 1)}
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") event.currentTarget.blur();
          }}
          onBlur={() => {
            const text = raw;
            setRaw(null);
            if (text !== src) writeSrc(text);
          }}
        />
      </div>
    );
  }

  const lastRules = grid.rules[grid.rows.length] ?? [];
  const bars = grid.separators.map((sep) => sep.includes("|"));

  return (
    <div
      ref={frame}
      className={cn("vis-table-block relative", open && "is-open")}
      contentEditable={false}
      onMouseUp={() => (dragging.current = false)}
    >
      {toolbar}
      <div ref={setFrameEl} className="vis-table-frame">
        {(caption !== null || label !== null) && (
          <div className="vis-table-caption">
            {caption !== null &&
              (readOnly ? (
                <span>{caption.text}</span>
              ) : (
                <input
                  className="vis-table-caption-input"
                  aria-label={t("Caption")}
                  placeholder={t("Add a caption")}
                  spellCheck
                  value={caption.text}
                  size={Math.max(caption.text.length, t("Add a caption").length) + 1}
                  onFocus={() => {
                    setCaptionFocus(true);
                    moveTo(null);
                  }}
                  onBlur={() => setCaptionFocus(false)}
                  onChange={(event) =>
                    writeSrc(setCaptionText(src, event.target.value))
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === "ArrowDown") {
                      event.preventDefault();
                      moveTo({ row: 0, col: 0 });
                    } else if (event.key === "Escape" || event.key === "ArrowUp") {
                      event.preventDefault();
                      event.currentTarget.blur();
                      props.onExit(event.key === "Escape" ? "after" : "before");
                    }
                  }}
                />
              ))}
            {label !== null && <span className="vis-table-label">{label}</span>}
          </div>
        )}
        <table
          ref={setTableEl}
          className={cn(
            "vis-table-grid",
            pageWide && "is-page-wide",
            shown.columns.some((column) => wraps(column.raw)) && "has-wraps",
          )}
          style={{
            fontSize: TEXT_SIZES[tableSize(src) ?? "normal"],
            marginLeft: drag?.moved && !pageWide ? drag.left : undefined,
          }}
          onCopy={onCopy}
        >
          <colgroup>
            {!readOnly && <col style={{ width: HANDLE_GAP }} />}
            {Array.from({ length: layout.width }, (_, c) => (
              <col key={c} style={columnStyle(c)} />
            ))}
          </colgroup>
          <tbody>
            {readOnly ? (
              <tr className="vis-table-rooms" aria-hidden>
                {Array.from({ length: layout.width }, (_, c) => (
                  <td key={c} style={columnStyle(c)}>
                    <div style={{ width: columnRoom(c) }} />
                  </td>
                ))}
              </tr>
            ) : (
              <tr className="vis-table-handles" aria-hidden>
                <td />
                {Array.from({ length: layout.width }, (_, c) => (
                  <td key={c} style={columnStyle(c)}>
                    <div style={{ width: columnRoom(c) }} />
                    {/* A page's edge doesn't move: the last column takes the rest. */}
                    {open &&
                      grid.columns[c] !== undefined &&
                      room > 0 &&
                      !(isPageWide(grid) && c === layout.width - 1) && (
                        <ColumnGrip
                          height={tableHeight}
                          drag={drag?.col === c ? drag : null}
                          onStart={(x, grip) => startDrag(c, x, grip)}
                          onMove={moveDrag}
                          onEnd={endDrag}
                          onReset={() => write(clearColumnWidth(grid, c))}
                        />
                      )}
                    <button
                      type="button"
                      tabIndex={-1}
                      title={t("Select column")}
                      className={cn(
                        "vis-table-handle",
                        anchor !== null && c >= c0 && c <= c1 && "is-on",
                      )}
                      onMouseDown={(event) => {
                        event.preventDefault();
                        if (event.shiftKey && anchor !== null)
                          selectColumns(Math.min(c, c0), Math.max(c, c1));
                        else selectColumns(c, c);
                      }}
                    />
                  </td>
                ))}
              </tr>
            )}
            {grid.rows.map((_, r) => (
              <tr key={r}>
                {!readOnly && (
                  <td className="vis-table-row-handle-cell">
                    <button
                      type="button"
                      tabIndex={-1}
                      title={t("Select row")}
                      className={cn(
                        "vis-table-handle is-row",
                        anchor !== null && r >= r0 && r <= r1 && "is-on",
                      )}
                      onMouseDown={(event) => {
                        event.preventDefault();
                        if (event.shiftKey && anchor !== null)
                          selectRows(Math.min(r, r0), Math.max(r, r1));
                        else selectRows(r, r);
                      }}
                    />
                  </td>
                )}
                {layout.cells[r]
                  .filter((p) => !p.covered)
                  .map((p) => {
                    const editing = active === p && !readOnly;
                    const align = alignOf(p);
                    const top = lineOver(
                      grid.rules[r] ?? [],
                      p.col,
                      p.col + p.cols - 1,
                    );
                    const last = r + p.rows === grid.rows.length;
                    const bottom = last
                      ? lineOver(lastRules, p.col, p.col + p.cols - 1)
                      : null;
                    return (
                      <td
                        key={p.index}
                        colSpan={p.cols}
                        rowSpan={p.rows}
                        data-row={r}
                        data-col={p.col}
                        className={cn(
                          "vis-table-cell",
                          wrapsAt(shown, p) && "is-wrapping",
                          align === "c" && "text-center",
                          align === "r" && "text-right",
                          top !== null && `line-top-${top}`,
                          bottom !== null && `line-bottom-${bottom}`,
                          bars[p.col] && "line-left",
                          bars[p.col + p.cols] && "line-right",
                          several && inRange(p) && "is-selected",
                          editing && "is-active",
                        )}
                        onMouseDown={(event) => {
                          if (readOnly || editing) return;
                          event.preventDefault();
                          dragging.current = !event.shiftKey;
                          select({ row: p.row, col: p.col }, event.shiftKey);
                        }}
                        onMouseEnter={(event) => {
                          if (
                            !dragging.current ||
                            event.buttons !== 1 ||
                            anchor === null
                          )
                            return;
                          setFocus({ row: p.row, col: p.col });
                        }}
                      >
                        {editing ? (
                          <CellInput
                            wrapping={wrapsAt(shown, p)}
                            aria-label={t("Row {row}, column {column}", {
                              row: p.row + 1,
                              column: p.col + 1,
                            })}
                            spellCheck={false}
                            autoFocus
                            value={draft ?? p.content}
                            onFocus={(event) => {
                              const end = caretAtEnd.current
                                ? event.currentTarget.value.length
                                : 0;
                              caretAtEnd.current = false;
                              if (end > 0)
                                event.currentTarget.setSelectionRange(end, end);
                            }}
                            onChange={(event) => typed(event.target.value)}
                            onKeyDown={onKeyDown}
                            onPaste={onPaste}
                          />
                        ) : (
                          <span
                            className="vis-table-text"
                            dangerouslySetInnerHTML={{
                              __html: renderCellHtml(p.content),
                            }}
                          />
                        )}
                      </td>
                    );
                  })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!readOnly && !notice && problem !== undefined && (
        <TableProblemNote
          problem={problem}
          src={src}
          grid={grid}
          setup={setup}
          onChange={writeSrc}
        />
      )}
      {notice && props.pasted !== undefined && (
        <div ref={noticeRef} className="vis-table-notice" role="status">
          <Check className="size-4 text-success" aria-hidden />
          <span>
            {t("Pasted {rows} and {columns} as a table", {
              rows: tn(props.pasted.rows, "{count} row", "{count} rows"),
              columns: tn(props.pasted.columns, "{count} column", "{count} columns"),
            })}
          </span>
          {props.pasted.onUnformatted !== undefined && (
            <button
              type="button"
              className="vis-table-notice-action"
              onClick={() => {
                setNotice(false);
                props.pasted?.onUnformatted?.();
              }}
            >
              {t("Without formatting")}
            </button>
          )}
          {props.pasted.onPlain !== undefined && (
            <button
              type="button"
              className="vis-table-notice-action"
              onClick={() => {
                setNotice(false);
                props.pasted?.onPlain?.();
              }}
            >
              {t("As plain text")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The row handles' own column, in pixels. */
const HANDLE_GAP = 17;

/** The table's letters, drawn as much smaller as LaTeX prints them. */
const TEXT_SIZES: Record<TableSize, string> = {
  normal: "0.9em",
  small: "0.82em",
  footnotesize: "0.74em",
  scriptsize: "0.65em",
};

/** Whether a cell's text breaks over lines: its column has a width, and
 *  no merge gives the cell another. */
function wrapsAt(grid: TableGrid, placed: PlacedCell): boolean {
  if (placed.cols > 1 || grid.columns[placed.col] === undefined) return false;
  if (!wraps(grid.columns[placed.col].raw)) return false;
  return parseCell(grid.rows[placed.row][placed.index]).multirow?.width !== "*";
}

type CellField = HTMLInputElement | HTMLTextAreaElement;

const atEnd = (field: CellField) =>
  field.selectionStart === field.value.length &&
  field.selectionEnd === field.value.length;

/** The field a cell is typed in: one line, or as many as its text
 *  takes in a column with a width. */
function CellInput({
  wrapping,
  ...field
}: {
  wrapping: boolean;
  value: string;
} & Pick<React.ComponentProps<"input">, "aria-label" | "spellCheck" | "autoFocus"> & {
    onFocus: (event: React.FocusEvent<CellField>) => void;
    onChange: (event: React.ChangeEvent<CellField>) => void;
    onKeyDown: (event: React.KeyboardEvent<CellField>) => void;
    onPaste: (event: React.ClipboardEvent) => void;
  }) {
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (el === null) return;
    el.style.height = "0";
    el.style.height = `${el.scrollHeight}px`;
  });
  return wrapping ? (
    <textarea ref={area} rows={1} className="vis-table-input is-wrapping" {...field} />
  ) : (
    <input
      className="vis-table-input"
      size={Math.max(field.value.length, 2) + 1}
      {...field}
    />
  );
}

/** The cell that owns a place (or null past a short row). */
function ownerAt(
  layout: ReturnType<typeof layoutTable>,
  place: Place,
): PlacedCell | null {
  return layout.owner[place.row]?.[place.col] ?? null;
}
