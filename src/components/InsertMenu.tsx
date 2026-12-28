import {
  Fragment,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  Award,
  BadgeCheck,
  BookA,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  FileSpreadsheet,
  FlaskConical,
  Image,
  ListChecks,
  MessageSquareText,
  ChartColumn,
  Hexagon,
  Pin,
  Plus,
  Puzzle,
  Quote,
  ScrollText,
  Search,
  Sigma,
  Superscript,
  Table,
  Tag,
  TextAlignCenter,
  TextQuote,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { InsertPreview } from "@/components/InsertPreview";
import { TableSizePicker } from "@/components/TableSizePicker";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FIGURE_SCAFFOLD, TABLE_SCAFFOLD } from "@/lib/editor-insert";
import { INSERT_QUOTE_ENVS } from "@/lib/visual/extensions";
import { t } from "@scholarkit/i18n";

interface Entry {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Extra words the search field matches. */
  keywords?: string;
  /** The LaTeX it writes, shown under the preview. */
  code?: string;
  /** What an environment prints as its name. */
  name?: string;
  /** Without one, the entry asks for a table size next to the list. */
  run?: () => void;
}

interface Group {
  name: string;
  entries: Entry[];
}

export interface InsertMenuProps {
  /** The standard theorem environments, then the document's own. */
  theorems: { env: string; label: string }[];
  /** quote, quotation, center and abstract. */
  onEnv: (env: string) => void;
  onTheorem: (env: string) => void;
  onNewTheorem: () => void;
  onFigure: () => void;
  onDiagram: () => void;
  /** Asks which reference: the list of keys (Code), the Bibliography panel (Visual). */
  onCitation: () => void;
  onFootnote: () => void;
  onMath: () => void;
  onCsv: () => void;
  /** Missing while Chart is hidden: then a plot comes with the CSV assistant. */
  onChart?: () => void;
  /** Missing while Molecule is hidden. */
  onMolecule?: () => void;
  /** Inserts a table as it is (Code)… */
  onTable?: () => void;
  /** …or asks for its size first (Visual). */
  onTableSize?: (columns: number, rows: number) => void;
}

const ENVS: Record<string, { description: string; icon: LucideIcon }> = {
  abstract: {
    description: t("A short summary at the start of the paper"),
    icon: ScrollText,
  },
  quote: { description: t("A short quotation, set apart from the text"), icon: Quote },
  quotation: {
    description: t("A longer quotation, in several paragraphs"),
    icon: TextQuote,
  },
  center: { description: t("Text in the middle of the page"), icon: TextAlignCenter },
};

const THEOREMS: Record<string, { description: string; icon: LucideIcon }> = {
  theorem: { description: t("An important statement that you prove"), icon: Award },
  lemma: {
    description: t("A smaller result that helps prove a theorem"),
    icon: Puzzle,
  },
  corollary: {
    description: t("A result that follows directly from another"),
    icon: CornerDownRight,
  },
  proposition: {
    description: t("A proven statement, smaller than a theorem"),
    icon: BadgeCheck,
  },
  definition: { description: t("The exact meaning of a term"), icon: BookA },
  remark: {
    description: t("A comment on a result or a definition"),
    icon: MessageSquareText,
  },
  example: {
    description: t("A case that shows how something works"),
    icon: FlaskConical,
  },
  proof: {
    description: t("The steps that show a statement is true"),
    icon: ListChecks,
  },
  fact: { description: t("A known statement, given without proof"), icon: Pin },
};

function envCode(env: string): string {
  return `\\begin{${env}}\n  \n\\end{${env}}`;
}

function insertGroups(props: InsertMenuProps): Group[] {
  return [
    {
      name: t("Figures and tables"),
      entries: [
        {
          id: "figure",
          label: t("Figure"),
          description: t("A picture with a number and a caption"),
          icon: Image,
          keywords: "image includegraphics",
          // The width would not fit the preview's line.
          code: FIGURE_SCAFFOLD.replace(/\[[^\]]*\]/, "[…]"),
          run: props.onFigure,
        },
        {
          id: "diagram",
          label: t("Diagram…"),
          description: t("A drawing of boxes and arrows"),
          icon: Workflow,
          keywords: "flowchart",
          run: props.onDiagram,
        },
        ...(props.onChart
          ? [
              {
                id: "chart",
                label: t("Chart…"),
                description: t(
                  "Bars, box plots, histograms and trends from a table, a CSV file or an Excel file",
                ),
                icon: ChartColumn,
                keywords: "plot graph pgfplots data",
                run: props.onChart,
              },
            ]
          : []),
        ...(props.onMolecule
          ? [
              {
                id: "molecule",
                label: t("Molecule…"),
                description: t(
                  "Structures, reactions and mechanisms. Draw them, or type a name.",
                ),
                icon: Hexagon,
                keywords: "chemistry chemfig smiles reaction",
                run: props.onMolecule,
              },
            ]
          : []),
        {
          id: "table",
          label: t("Table"),
          description: t("Rows and columns with a caption"),
          icon: Table,
          keywords: "tabular",
          code: TABLE_SCAFFOLD,
          run: props.onTable,
        },
        {
          id: "csv",
          label: props.onChart
            ? t("Table from a CSV file…")
            : t("Table or plot from CSV…"),
          description: props.onChart
            ? t("The rows of a data file, as a table")
            : t("A data file, as a table or a chart"),
          icon: FileSpreadsheet,
          keywords: props.onChart ? "data" : "pgfplots",
          run: props.onCsv,
        },
      ],
    },
    {
      name: t("Math and notes"),
      entries: [
        {
          id: "citation",
          label: t("Citation…"),
          description: t("A reference from your bibliography"),
          icon: BookOpen,
          keywords: "\\cite reference source bibliography",
          code: "\\cite{}",
          run: props.onCitation,
        },
        {
          id: "math",
          label: t("Display math"),
          description: t("A formula on its own line"),
          icon: Sigma,
          keywords: "equation \\[",
          code: "\\[\n  \n\\]",
          run: props.onMath,
        },
        {
          id: "footnote",
          label: t("Footnote"),
          description: t("A note at the bottom of the page"),
          icon: Superscript,
          keywords: "\\footnote",
          code: "\\footnote{}",
          run: props.onFootnote,
        },
      ],
    },
    {
      name: t("Text"),
      entries: ["abstract", "quote", "quotation", "center"].map((env) => ({
        id: env,
        label: INSERT_QUOTE_ENVS.find((entry) => entry.env === env)?.label ?? env,
        ...ENVS[env]!,
        code: envCode(env),
        run: () => props.onEnv(env),
      })),
    },
    {
      name: t("Theorems"),
      entries: [
        ...props.theorems.map(({ env, label }) => ({
          id: env,
          label,
          name: label,
          ...(THEOREMS[env] ?? {
            description: t("Your own, from the preamble"),
            icon: Tag,
          }),
          code: envCode(env),
          run: () => props.onTheorem(env),
        })),
        {
          id: "new-theorem",
          label: t("New theorem environment…"),
          description: t("Your own kind, such as Conjecture or Claim"),
          icon: Plus,
          keywords: "newtheorem",
          code: "\\newtheorem{conjecture}\n  {Conjecture}",
          run: props.onNewTheorem,
        },
      ],
    },
  ];
}

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** The entries with every word of the query, in their groups. */
function filterGroups(groups: Group[], query: string): Group[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return groups;
  return groups
    .map((group) => ({
      ...group,
      entries: group.entries.filter((entry) => {
        const text = fold(
          `${entry.label} ${entry.description} ${entry.id} ${entry.keywords ?? ""}`,
        );
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((group) => group.entries.length > 0);
}

/** A name that starts with the query goes before a match in a description. */
function firstMatch(entries: Entry[], query: string): number {
  const start = fold(query).trim();
  if (start === "") return 0;
  return Math.max(
    0,
    entries.findIndex(
      (entry) => fold(entry.label).startsWith(start) || entry.id.startsWith(start),
    ),
  );
}

/**
 * The Insert menu of both faces: a small menu with a search field, and
 * next to it what the highlighted entry is and how it looks in the PDF.
 */
export function InsertMenu(props: InsertMenuProps) {
  const [open, setOpen] = useState(false);
  // How wide the menu can get before it would have to move left.
  const [room, setRoom] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // The editor, a table's first cell or a dialog takes the focus after a pick.
  const picked = useRef(false);

  function pick(run: () => void) {
    picked.current = true;
    setOpen(false);
    run();
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          picked.current = false;
          const left = triggerRef.current?.getBoundingClientRect().left ?? 0;
          setRoom(window.innerWidth - left - EDGE);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          ref={triggerRef}
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-xs"
        >
          <Plus className="size-3.5" />
          {t("Insert")}
          <ChevronDown className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={t("Insert")}
        collisionPadding={EDGE}
        // Only the cards are there: a click between them reaches the editor.
        className="pointer-events-none w-auto flex-row items-start gap-1.5 bg-transparent p-0 text-[13px] shadow-none ring-0 dark:ring-0"
        onCloseAutoFocus={(event) => {
          if (picked.current) event.preventDefault();
        }}
      >
        <InsertList {...props} pick={pick} room={room} />
      </PopoverContent>
    </Popover>
  );
}

/** The space around the menu, in pixels, and between its cards. */
const EDGE = 8;
const GAP = 6;
const PREVIEW_WIDTH = 272;
const PICKER_HEIGHT = 270;
const ROW = 28;

const CARD =
  "pointer-events-auto relative flex max-h-(--radix-popover-content-available-height) flex-none flex-col overflow-hidden rounded-lg bg-popover shadow-lg ring-1 ring-foreground/10";

const SEPARATOR = "mx-0.5 my-1 h-px bg-border";

/** Where the highlight is: a row of the menu, or one of its theorems. */
interface Position {
  row: number;
  theorem: number | null;
}

function InsertList({
  pick,
  room,
  ...props
}: InsertMenuProps & { pick: (run: () => void) => void; room: number }) {
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<Position>({ row: 0, theorem: null });
  const menuRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  // The menu keeps the width it opens with while a search leaves fewer rows.
  const [width, setWidth] = useState<number>();
  // Where the row of the theorems is, so their list opens next to it.
  const [theoremsTop, setTheoremsTop] = useState(0);
  const id = useId();

  const all = insertGroups(props);
  const theorems = all[all.length - 1]!;
  const searching = query.trim() !== "";
  // The cards stand side by side where they fit, and never push the menu left.
  const menuWidth = width ?? 0;
  const besides = room >= 2 * menuWidth + GAP;
  // The theorems have their own list, except in a search or a narrow window.
  const flat = searching || !besides;
  const groups = flat ? filterGroups(all, query) : all.slice(0, -1);
  const entries = groups.flatMap((group) => group.entries);
  const theoremsRow = flat ? -1 : entries.length;
  const showsTheorems = position.row === theoremsRow;
  const current = showsTheorems
    ? position.theorem === null
      ? undefined
      : theorems.entries[position.theorem]
    : entries[position.row];
  const asksSize = current !== undefined && current.run === undefined;

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (menu === null) return;
    setWidth(menu.offsetWidth);
    setTheoremsTop(menu.querySelector<HTMLElement>("[data-theorems]")?.offsetTop ?? 0);
  }, []);

  const used = showsTheorems ? 2 * (menuWidth + GAP) : menuWidth + GAP;
  const showsPreview = room >= used + PREVIEW_WIDTH;

  function move(next: Position) {
    setPosition(next);
    const key =
      next.theorem !== null
        ? theorems.entries[next.theorem]?.id
        : next.row === theoremsRow
          ? "theorems"
          : entries[next.row]?.id;
    document.getElementById(`${id}-${key}`)?.scrollIntoView({ block: "nearest" });
  }

  function search(next: string) {
    setQuery(next);
    const found = next.trim() === "" ? [] : filterGroups(all, next);
    setPosition({
      row: firstMatch(
        found.flatMap((group) => group.entries),
        next,
      ),
      theorem: null,
    });
  }

  function accept(entry: Entry | undefined) {
    if (entry === undefined) {
      if (showsTheorems) move({ row: theoremsRow, theorem: 0 });
    } else if (entry.run) {
      pick(entry.run);
    } else {
      // The size picker shows next to the menu; the focus goes there.
      setPosition({ row: entries.indexOf(entry), theorem: null });
      requestAnimationFrame(() =>
        pickerRef.current?.querySelector<HTMLElement>("[data-start]")?.focus(),
      );
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    const inTheorems = position.theorem !== null;
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step !== 0) {
      const count = inTheorems
        ? theorems.entries.length
        : entries.length + (flat ? 0 : 1);
      if (count === 0) return;
      const next =
        ((inTheorems ? position.theorem! : position.row) + step + count) % count;
      move(inTheorems ? { ...position, theorem: next } : { row: next, theorem: null });
    } else if (event.key === "Enter") {
      accept(current);
    } else if (event.key === "ArrowLeft" && inTheorems) {
      move({ row: theoremsRow, theorem: null });
    } else if (
      event.key === "ArrowRight" &&
      !inTheorems &&
      (showsTheorems || asksSize) &&
      event.currentTarget.selectionStart === query.length
    ) {
      accept(current);
    } else {
      return;
    }
    event.preventDefault();
  }

  function hover(next: Position) {
    if (next.row === position.row && next.theorem === position.theorem) return;
    // The size picker keeps its row once it is in use.
    if (pickerRef.current?.contains(document.activeElement)) return;
    setPosition(next);
  }

  const option = (entry: Entry, at: Position) => (
    <Row
      key={entry.id}
      id={`${id}-${entry.id}`}
      icon={entry.icon}
      label={entry.label}
      on={entry === current}
      describedBy={entry === current ? `${id}-about` : undefined}
      opens={entry.run === undefined}
      onHover={() => hover(at)}
      onClick={() => accept(entry)}
    />
  );

  // Without room for the preview, the description stays, under the rows.
  const about = current && !showsPreview && !asksSize && (
    <p
      id={`${id}-about`}
      className="flex-none border-t px-3 py-2 text-xs text-muted-foreground"
    >
      {current.description}
    </p>
  );

  const theoremsHeight = (theorems.entries.length + 1) * ROW;

  return (
    <div className={cn("flex items-start gap-1.5", !besides && "flex-col")}>
      <div
        ref={menuRef}
        className={cn(CARD, "max-w-[calc(100vw-16px)] min-w-53")}
        style={{
          width,
          // The size picker goes under the menu when it can't go next to it.
          maxHeight:
            asksSize && !besides
              ? `calc(var(--radix-popover-content-available-height) - ${PICKER_HEIGHT}px)`
              : undefined,
        }}
      >
        <div className="flex h-9 flex-none items-center gap-2 border-b px-3">
          <Search className="size-3.5 flex-none text-muted-foreground" aria-hidden />
          <input
            type="text"
            role="combobox"
            aria-label={t("Search")}
            aria-expanded
            aria-autocomplete="list"
            aria-controls={
              showsTheorems ? `${id}-list ${id}-theorems-list` : `${id}-list`
            }
            aria-activedescendant={
              current
                ? `${id}-${current.id}`
                : showsTheorems
                  ? `${id}-theorems`
                  : undefined
            }
            className="w-0 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
            placeholder={t("Search")}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => search(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        <div
          id={`${id}-list`}
          role="listbox"
          aria-label={t("Insert")}
          className="min-h-0 flex-1 scroll-py-1 overflow-y-auto p-1"
        >
          {searching && entries.length === 0 && (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">
              {t("Nothing matches “{query}”.", { query: query.trim() })}
            </p>
          )}
          {groups.map((group, i) => (
            <div key={group.name} role="group" aria-label={group.name}>
              {i > 0 && <div className={SEPARATOR} />}
              {group.entries.map((entry) =>
                option(entry, { row: entries.indexOf(entry), theorem: null }),
              )}
            </div>
          ))}
          {!flat && (
            <div data-theorems>
              <div className={SEPARATOR} />
              <Row
                id={`${id}-theorems`}
                icon={Award}
                label={theorems.name}
                on={showsTheorems}
                opens
                onHover={() => hover({ row: theoremsRow, theorem: null })}
                onClick={() => move({ row: theoremsRow, theorem: 0 })}
              />
            </div>
          )}
        </div>
        {!showsTheorems && about}
      </div>
      <div
        className="flex items-start gap-1.5"
        style={{
          // Next to its row, or higher where the window ends.
          marginTop: showsTheorems
            ? `max(0px, min(${theoremsTop + 5}px, calc(var(--radix-popover-content-available-height) - ${theoremsHeight}px)))`
            : undefined,
        }}
      >
        {showsTheorems && (
          <div
            className={cn(CARD, "max-w-[calc(100vw-16px)]")}
            style={{ minWidth: width }}
          >
            <div
              id={`${id}-theorems-list`}
              role="listbox"
              aria-label={theorems.name}
              className="min-h-0 flex-1 scroll-py-1 overflow-y-auto p-1"
            >
              {theorems.entries.map((entry, i) => (
                <Fragment key={entry.id}>
                  {i === theorems.entries.length - 1 && <div className={SEPARATOR} />}
                  {option(entry, { row: theoremsRow, theorem: i })}
                </Fragment>
              ))}
            </div>
            {about}
          </div>
        )}
        {asksSize && (
          <div ref={pickerRef} className={cn(CARD, "p-2")}>
            <Description id={`${id}-about`} entry={current} />
            <TableSizePicker
              onPick={(columns, rows) => pick(() => props.onTableSize?.(columns, rows))}
            />
          </div>
        )}
        {current && !asksSize && showsPreview && (
          <About id={`${id}-about`} entry={current} />
        )}
      </div>
    </div>
  );
}

function Row({
  id,
  icon: Icon,
  label,
  on,
  opens,
  describedBy,
  onHover,
  onClick,
}: {
  id: string;
  icon: LucideIcon;
  label: string;
  on: boolean;
  /** Something opens next to the row. */
  opens?: boolean;
  describedBy?: string;
  onHover: () => void;
  onClick: () => void;
}) {
  return (
    <button
      id={id}
      type="button"
      role="option"
      tabIndex={-1}
      aria-selected={on}
      aria-describedby={describedBy}
      className={cn(
        "flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left whitespace-nowrap outline-none pointer-coarse:h-9",
        on && "bg-accent",
      )}
      // Move, not enter: a list that scrolls under a still pointer keeps its highlight.
      onMouseMove={onHover}
      onClick={onClick}
    >
      <Icon className="size-3.5 flex-none text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {opens && (
        <ChevronRight
          className="size-3.5 flex-none text-muted-foreground"
          aria-hidden
        />
      )}
    </button>
  );
}

function Description({ id, entry }: { id: string; entry: Entry }) {
  return (
    <div className="p-1">
      <div className="font-medium">{entry.label}</div>
      <p id={id} className="mt-0.5 text-xs text-muted-foreground">
        {entry.description}
      </p>
    </div>
  );
}

/** The highlighted entry: how it looks in the PDF, what it is and its LaTeX. */
function About({ id, entry }: { id: string; entry: Entry }) {
  return (
    <div className={cn(CARD, "p-2")} style={{ width: PREVIEW_WIDTH }}>
      <div aria-hidden>
        <InsertPreview id={entry.id} name={entry.name ?? ""} />
      </div>
      <div className="pt-1.5">
        <Description id={id} entry={entry} />
      </div>
      {entry.code !== undefined && (
        <pre
          aria-hidden
          className="mt-1.5 overflow-hidden rounded-md bg-muted px-2.5 py-2 font-mono text-2xs leading-relaxed"
        >
          {entry.code}
        </pre>
      )}
    </div>
  );
}
