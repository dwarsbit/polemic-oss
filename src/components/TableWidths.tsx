import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { MoveHorizontal, TriangleAlert } from "lucide-react";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { readColumn } from "@/lib/table-columns";
import {
  fitFloat,
  fitToPageWidth,
  floatShape,
  replaceTable,
  setFloatShape,
  setTableSize,
  TABLE_SIZES,
  tableIn,
  tableSize,
  toFloat,
  toLongTable,
  type FitStep,
  type TableSize,
} from "@/lib/table-float";
import { serializeTable, type TableGrid } from "@/lib/table-grid";
import { paperLength, type TableProblem } from "@/lib/table-problems";
import { documentSetup, type DocumentSetup } from "@/lib/document-setup";
import { projectSetup } from "@/lib/project-texts";
import { fitToText, isPageWide, isTextWide } from "@/lib/table-width";
import { useProjectStore } from "@/store/project";
import { formatNumber, t } from "@scholarkit/i18n";

/** The space left and right of a cell's text together, in pixels
 *  (`.vis-table-cell`'s padding). */
export const CELL_GAP = 22.4;

/** Points in a typical line of text, to draw lengths such as 3cm. */
const TEXT_POINTS = 360;
const POINTS: Record<string, number> = {
  pt: 1,
  cm: 28.45,
  mm: 2.845,
  in: 72.27,
  em: 10,
  ex: 4.3,
};

/** The share of the text width a column takes; null when its text or
 *  the other columns decide. */
export function drawnShare(raw: string): number | null {
  const { width } = readColumn(raw);
  if (width?.kind === "share") return width.share;
  if (width?.kind !== "fixed") return null;
  const m = /^([\d.]+)\s*([a-z]{2})$/.exec(width.length);
  const points = m === null ? undefined : POINTS[m[2]];
  return points === undefined ? null : (Number(m![1]) * points) / TEXT_POINTS;
}

/** How the project's main file sets up its pages, read again when
 *  `open` changes. */
export function useDocumentSetup(open = false): DocumentSetup {
  const mainFile = useProjectStore((s) => s.mainFile);
  const [setup, setSetup] = useState(() => documentSetup(""));
  useEffect(() => {
    let current = true;
    void projectSetup().then((next) => {
      if (current) setSetup(next);
    });
    return () => {
      current = false;
    };
  }, [mainFile, open]);
  return setup;
}

/** The size of an element's content, kept up to date. */
export function useContentSize(element: HTMLElement | null): {
  width: number;
  height: number;
} {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (element === null) return;
    const measure = () => {
      const style = getComputedStyle(element);
      const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const next = {
        width: element.clientWidth - (Number.isNaN(pad) ? 0 : pad),
        height: element.offsetHeight,
      };
      setSize((before) =>
        before.width === next.width && before.height === next.height ? before : next,
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return size;
}

function sizeLabel(size: TableSize): string {
  switch (size) {
    case "normal":
      return t("Normal");
    case "small":
      return t("Small");
    case "footnotesize":
      return t("Smaller");
    case "scriptsize":
      return t("Smallest");
  }
}

/** What the Width menu holds: the table's width, its text size and how
 *  it stands on the page. */
export function WidthMenuItems({
  src,
  grid,
  setup,
  onChange,
}: {
  src: string;
  grid: TableGrid;
  setup: DocumentSetup;
  onChange: (src: string) => void;
}) {
  const { twoColumns } = setup;
  const shape = floatShape(src);
  const size = tableSize(src);
  const long = grid.long !== null;
  const otherKind = long ? toFloat(src) : toLongTable(src, setup.continued);
  const width = isPageWide(grid) ? "page" : isTextWide(grid) ? "text" : "";
  const toText = () => {
    const table = tableIn(src);
    if (table === null) return;
    onChange(
      replaceTable(src, table.from, table.to, serializeTable(fitToText(table.grid))),
    );
  };
  return (
    <>
      <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
        {t("Table")}
      </DropdownMenuLabel>
      <DropdownMenuRadioGroup value={width}>
        <DropdownMenuRadioItem value="text" onSelect={toText}>
          {t("As wide as its text")}
        </DropdownMenuRadioItem>
        <DropdownMenuRadioItem
          value="page"
          onSelect={() => onChange(fitToPageWidth(src, twoColumns))}
        >
          {t("As wide as the page's text")}
        </DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
      {otherKind !== null && (long || !twoColumns) && (
        <DropdownMenuCheckboxItem checked={long} onSelect={() => onChange(otherKind)}>
          {t("Continue on the next page")}
        </DropdownMenuCheckboxItem>
      )}
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          {t("Text size")}
          <span className="ml-auto pl-4 text-muted-foreground">
            {size !== null && sizeLabel(size)}
          </span>
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup value={size ?? ""}>
            {TABLE_SIZES.map((value) => (
              <DropdownMenuRadioItem
                key={value}
                value={value}
                onSelect={() => onChange(setTableSize(src, value))}
              >
                {sizeLabel(value)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      {shape !== null && (
        <DropdownMenuCheckboxItem
          checked={shape.sideways}
          onSelect={() => onChange(setFloatShape(src, { sideways: !shape.sideways }))}
        >
          {t("Turn sideways")}
        </DropdownMenuCheckboxItem>
      )}
      {shape !== null && !long && (twoColumns || shape.across) && (
        <DropdownMenuCheckboxItem
          checked={shape.across}
          onSelect={() => onChange(setFloatShape(src, { across: !shape.across }))}
        >
          {t("Across both columns")}
        </DropdownMenuCheckboxItem>
      )}
    </>
  );
}

function stepLabel(step: FitStep): string {
  switch (step) {
    case "page":
      return t("Fit to the page");
    case "smaller":
      return t("Make the text smaller");
    case "sideways":
      return t("Turn sideways");
  }
}

/** Under a table that didn't fit in the last compile: by how much, and
 *  the next thing that helps. */
export function TableProblemNote({
  problem,
  src,
  grid,
  setup,
  onChange,
}: {
  problem: TableProblem;
  src: string;
  grid: TableGrid;
  setup: DocumentSetup;
  onChange: (src: string) => void;
}) {
  const { twoColumns } = setup;
  if (problem.wide === null) {
    if (problem.tall === null) return null;
    const long = twoColumns ? null : toLongTable(src, setup.continued);
    return (
      <Note
        action={long === null ? null : t("Continue on the next page")}
        onAction={() => long !== null && onChange(long)}
      >
        {t("{length} too long for one page", { length: paperLength(problem.tall) })}
      </Note>
    );
  }
  const fit = fitFloat(src, twoColumns);
  const length = paperLength(problem.wide);
  return (
    <Note
      action={fit === null ? null : stepLabel(fit.step)}
      onAction={() => fit !== null && onChange(fit.src)}
    >
      {isPageWide(grid)
        ? t("Text sticks {length} out of its column", { length })
        : t("{length} wider than the page's text", { length })}
    </Note>
  );
}

function Note({
  action,
  onAction,
  children,
}: {
  action: string | null;
  onAction: () => void;
  children: ReactNode;
}) {
  return (
    <div className="vis-table-notice is-problem" role="status">
      <TriangleAlert className="size-4 text-warning" aria-hidden />
      <span>{children}</span>
      {action !== null && (
        <button
          type="button"
          className="vis-table-notice-action"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onAction}
        >
          {action}
        </button>
      )}
    </div>
  );
}

/** A column's edge while it is dragged. */
export interface ColumnDrag {
  col: number;
  /** Where the pointer went down, and how wide the column was there. */
  startX: number;
  startWidth: number;
  /** The table's left edge, kept in place while a column changes. */
  left: number;
  share: number;
  moved: boolean;
}

/** The edge of a column: drag it to set the width, double-click to go
 *  back to the width of the text. */
export function ColumnGrip({
  height,
  drag,
  onStart,
  onMove,
  onEnd,
  onReset,
}: {
  height: number;
  /** Set while this edge is dragged. */
  drag: ColumnDrag | null;
  onStart: (x: number, grip: HTMLElement) => void;
  onMove: (x: number) => void;
  onEnd: (cancelled: boolean) => void;
  onReset: () => void;
}) {
  // The label stands on the side of the edge that has room for it.
  const [before, setBefore] = useState(false);
  return (
    <span
      className={drag === null ? "vis-table-grip" : "vis-table-grip is-dragging"}
      style={{ height }}
      title={drag === null ? t("Drag to set the column's width") : undefined}
      onMouseDown={(event) => {
        // Keep the focus in the cell, and don't start selecting cells.
        event.preventDefault();
        event.stopPropagation();
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        onStart(event.clientX, event.currentTarget);
      }}
      onPointerMove={(event) => {
        if (drag === null) return;
        const frame = event.currentTarget
          .closest(".vis-table-frame")
          ?.getBoundingClientRect();
        setBefore(frame !== undefined && event.clientX > frame.left + frame.width / 2);
        onMove(event.clientX);
      }}
      onPointerUp={() => drag !== null && onEnd(false)}
      onPointerCancel={() => drag !== null && onEnd(true)}
      onDoubleClick={onReset}
    >
      {drag?.moved && (
        <>
          <span className={`vis-table-grip-share ${before ? "is-before" : ""}`}>
            {t("{percent} of the text width", {
              percent: formatNumber(drag.share, { style: "percent" }),
            })}
          </span>
          <span className="vis-table-grip-knob">
            <MoveHorizontal className="size-3" aria-hidden />
          </span>
        </>
      )}
    </span>
  );
}
