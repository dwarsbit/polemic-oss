import {
  checkBlock,
  hasSteps,
  isWork,
  lineNumbers,
  mathBlock,
  minus,
  names,
  parts,
  plotBlock,
  textBlock,
  writeTex,
  type Block,
  type CheckBlock,
  type CheckResult,
  type MathBlock,
  type MathResult,
  type PlotBlock,
  type Result,
  type Results,
  type Sheet,
  type Solver,
  type Step,
  type TextBlock,
  type Tree,
  type Verdict,
} from "@scholarkit/formula";
import { t, tn } from "@scholarkit/i18n";
import { openContextMenu, showMenu, type MenuItem } from "@scholarkit/menu";
import {
  ChartSpline,
  Check,
  ChevronDown,
  Ellipsis,
  Lightbulb,
  ListOrdered,
  X,
} from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnswerLine, Holds, Steps } from "./Answer";
import { askMenu } from "./asks";
import { Dock } from "./Dock";
import { copyBlock, insertAfter, moveBlock, removeBlock, replaceBlock } from "./edit";
import { focusOn, type Field } from "./field";
import { MathField, type Way } from "./MathField";
import { Plot } from "./Plot";
import { plotFor } from "./plots";
import { partsOf, TextWithTex } from "./Tex";
import { hintWords, problemWords, taskWords, verdictWords, type Wrong } from "./words";

export interface SheetViewProps {
  sheet: Sheet;
  /** With a key, changes in a row are one step to undo. */
  onChange: (sheet: Sheet, key?: string) => void;
  solver: Solver;
  results: Results;
  onRetry: () => void;
  /** What else a plot's menu offers, such as downloading it. */
  plotMenu?: (block: PlotBlock) => MenuItem[];
  autoFocus?: boolean;
}

/** Something the keyboard can go to: a line, or one line of work to check. */
type Place = string;
const placeOf = (id: string, line?: number): Place =>
  line === undefined ? id : `${id}:${line}`;

interface Desk {
  sheet: Sheet;
  solver: Solver;
  onChange: (sheet: Sheet, key?: string) => void;
  onRetry: () => void;
  on: string | null;
  setOn: (id: string) => void;
  /** Keeps where to go, for when the field is there. */
  go: (place: Place) => void;
  register: (place: Place, focus: (() => void) | null) => void;
  leave: (place: Place, way: Way) => void;
  add: (block: Block, after?: string) => void;
  remove: (id: string) => void;
  plotMenu: ((block: PlotBlock) => MenuItem[]) | undefined;
  fresh: string | null;
}
const DeskContext = createContext<Desk | null>(null);
const useDesk = () => useContext(DeskContext)!;

/** A sheet on its paper, with the bar to add to it. */
export function SheetView({
  sheet,
  onChange,
  solver,
  results,
  onRetry,
  plotMenu,
  autoFocus,
}: SheetViewProps) {
  const [on, setOn] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const fields = useRef(new Map<Place, () => void>());
  const wanted = useRef<Place | null>(autoFocus ? firstPlace(sheet.blocks) : null);
  const numbers = useMemo(() => lineNumbers(sheet.blocks), [sheet.blocks]);

  const go = (place: Place) => {
    const focus = fields.current.get(place);
    if (focus) focus();
    else wanted.current = place;
  };
  const register = (place: Place, focus: (() => void) | null) => {
    if (!focus) {
      fields.current.delete(place);
      return;
    }
    fields.current.set(place, focus);
    if (wanted.current !== place) return;
    wanted.current = null;
    focus();
  };
  const places = (): Place[] =>
    sheet.blocks.flatMap((block): Place[] =>
      block.kind === "check"
        ? block.lines.map((_, n) => placeOf(block.id, n))
        : block.kind === "plot"
          ? []
          : [placeOf(block.id)],
    );
  const leave = (place: Place, way: Way) => {
    const all = places();
    const next = all[all.indexOf(place) + (way === "up" ? -1 : 1)];
    if (next) go(next);
  };
  const add = (block: Block, after = on ?? undefined) => {
    onChange(insertAfter(sheet, after ?? null, block));
    setOn(block.id);
    setFresh(block.id);
    if (block.kind !== "plot")
      go(placeOf(block.id, block.kind === "check" ? 0 : undefined));
  };
  const remove = (id: string) => {
    const all = places();
    const at = all.findIndex((place) => place.split(":")[0] === id);
    onChange(removeBlock(sheet, id));
    const next = all.slice(0, Math.max(0, at)).at(-1);
    if (next) go(next);
  };
  const desk: Desk = {
    sheet,
    solver,
    onChange,
    onRetry,
    on,
    setOn,
    go,
    register,
    leave,
    add,
    remove,
    plotMenu,
    fresh,
  };

  return (
    <DeskContext value={desk}>
      <div className="fs-desk">
        <div className="fs-scroll">
          <main className="fs-paper">
            <Head sheet={sheet} results={results} onChange={onChange} />
            {sheet.blocks.map((block) => (
              <Shell key={block.id} block={block}>
                <Body
                  block={block}
                  result={results.get(block.id) ?? null}
                  number={numbers.get(block.id)}
                  only={sheet.blocks.length === 1}
                />
              </Shell>
            ))}
            {/* The rest of the paper: a click there goes on writing. */}
            <button
              type="button"
              className="fs-rest"
              tabIndex={-1}
              aria-label={t("Add a formula")}
              onClick={() => {
                const last = sheet.blocks.at(-1)!;
                if (last.kind === "math" && !last.tex.trim()) go(placeOf(last.id));
                else if (last.kind === "check")
                  go(placeOf(last.id, last.lines.length - 1));
                else add(mathBlock(), last.id);
              }}
            />
          </main>
        </div>
        <Dock
          onFormula={() => add(mathBlock())}
          onText={() => add(textBlock())}
          onPlot={() => add(plotBlock())}
          onCheck={() => add(checkBlock())}
        />
      </div>
    </DeskContext>
  );
}

const firstPlace = (blocks: Block[]): Place | null => {
  const empty = blocks.find(
    (block) =>
      (block.kind === "math" && !block.tex) ||
      (block.kind === "check" && !block.lines.some(Boolean)),
  );
  return empty ? placeOf(empty.id, empty.kind === "check" ? 0 : undefined) : null;
};

const isWrong = (one: Verdict | undefined): one is Wrong =>
  ["loses", "adds", "differs", "resized"].includes(one?.is ?? "");

/** What kind of sheet it is, its name, and how the work goes. */
function Head({
  sheet,
  results,
  onChange,
}: Pick<SheetViewProps, "sheet" | "results" | "onChange">) {
  const work = isWork(sheet);
  const check = work ? sheet.blocks.find((one) => one.kind === "check") : undefined;
  const own = check && results.get(check.id);
  const verdicts = own?.kind === "check" && !own.working ? own.verdicts : null;
  const wrong = verdicts?.filter(isWrong).length ?? 0;
  const right =
    !!verdicts &&
    verdicts.some(({ is }) => is === "right") &&
    verdicts.every(({ is }) => ["right", "given", "empty"].includes(is));
  return (
    <header className="fs-head">
      <div>
        <span className="fs-kind">{work ? t("Check my steps") : t("Sheet")}</span>
        <input
          className="fs-title"
          aria-label={t("Name")}
          value={sheet.name}
          placeholder={t("Untitled")}
          maxLength={120}
          onChange={(event) => onChange({ ...sheet, name: event.target.value }, "name")}
        />
      </div>
      <span role="status">
        {wrong > 0 ? (
          <span className="fs-badge is-bad">
            <X aria-hidden />
            {tn(wrong, "{count} step isn’t right", "{count} steps aren’t right")}
          </span>
        ) : right ? (
          <span className="fs-badge is-good">
            <Check aria-hidden />
            {t("Every step is right")}
          </span>
        ) : null}
      </span>
    </header>
  );
}

/** What every block has around it: its menu, and the outline of the one in use. */
function Shell({ block, children }: { block: Block; children: ReactNode }) {
  const { sheet, onChange, remove, on, setOn, plotMenu } = useDesk();
  const at = sheet.blocks.indexOf(block);
  const more = block.kind === "plot" ? (plotMenu?.(block) ?? []) : [];
  const menu: MenuItem[] = [
    ...(more.length ? [...more, "separator" as const] : []),
    {
      label: t("Move up"),
      disabled: at === 0,
      onSelect: () => onChange(moveBlock(sheet, block.id, -1)),
    },
    {
      label: t("Move down"),
      disabled: at === sheet.blocks.length - 1,
      onSelect: () => onChange(moveBlock(sheet, block.id, 1)),
    },
    { label: t("Duplicate"), onSelect: () => onChange(copyBlock(sheet, block.id)) },
    "separator",
    { label: t("Delete"), destructive: true, onSelect: () => remove(block.id) },
  ];
  return (
    <section
      className="fs-block"
      data-kind={block.kind}
      data-on={on === block.id || undefined}
      onPointerDown={() => setOn(block.id)}
      onFocusCapture={() => setOn(block.id)}
      onContextMenu={(event) => openContextMenu(event, menu)}
    >
      <button
        type="button"
        className="fs-handle fs-icon"
        title={t("More")}
        aria-label={t("More")}
        aria-haspopup="menu"
        onClick={(event) => {
          const { left, bottom } = event.currentTarget.getBoundingClientRect();
          showMenu({ x: left, y: bottom + 4, entries: menu });
        }}
      >
        <Ellipsis aria-hidden />
      </button>
      {children}
    </section>
  );
}

function Body({
  block,
  result,
  number,
  only,
}: {
  block: Block;
  result: Result | null;
  number: number | undefined;
  only: boolean;
}) {
  switch (block.kind) {
    case "text":
      return <TextLine block={block} />;
    case "math":
      return (
        <MathLine
          block={block}
          number={number!}
          only={only}
          result={result?.kind === "math" ? result : null}
        />
      );
    case "plot":
      return <PlotLine block={block} result={result} />;
    case "check":
      return (
        <CheckLines block={block} result={result?.kind === "check" ? result : null} />
      );
  }
}

/** A field that the sheet can send the keyboard to. */
function useField(place: Place) {
  const { register } = useDesk();
  const latest = useRef(register);
  useLayoutEffect(() => {
    latest.current = register;
  });
  return (field: Field | null) =>
    latest.current(place, field && (() => focusOn(field)));
}

function TextLine({ block }: { block: TextBlock }) {
  const { sheet, onChange, remove, register, leave, add } = useDesk();
  const area = useRef<HTMLTextAreaElement>(null);
  const [writing, setWriting] = useState(false);
  const place = placeOf(block.id);
  const latest = useRef(register);
  useLayoutEffect(() => {
    latest.current = register;
  });
  useEffect(() => {
    latest.current(place, () => {
      setWriting(true);
      area.current?.focus();
    });
    return () => latest.current(place, null);
  }, [place]);
  const hasTex = partsOf(block.text).some(({ tex }) => tex);
  return (
    <div className="fs-text">
      <span className="fs-grow" data-value={`${block.text}\u200b`}>
        <textarea
          ref={area}
          rows={1}
          value={block.text}
          aria-label={t("Text")}
          placeholder={t("Coffee of 90 °C stands in a room of 20 °C.")}
          onChange={(event) =>
            onChange(
              replaceBlock(sheet, { ...block, text: event.target.value }),
              `${block.id}:text`,
            )
          }
          onFocus={() => setWriting(true)}
          onBlur={() => setWriting(false)}
          onKeyDown={(event) => {
            const { selectionStart, selectionEnd, value } = event.currentTarget;
            if (event.key === "Backspace" && !value) {
              event.preventDefault();
              remove(block.id);
            } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              add(mathBlock(), block.id);
            } else if (event.key === "ArrowUp" && selectionEnd === 0) {
              event.preventDefault();
              leave(place, "up");
            } else if (event.key === "ArrowDown" && selectionStart === value.length) {
              event.preventDefault();
              leave(place, "down");
            }
          }}
        />
      </span>
      {hasTex && !writing && (
        // The same text with its formulas, over the field until someone types.
        <div
          className="fs-text-shown"
          aria-hidden
          onClick={() => area.current?.focus()}
        >
          <TextWithTex text={block.text} />
        </div>
      )}
    </div>
  );
}

function MathLine({
  block,
  number,
  result,
  only,
}: {
  block: MathBlock;
  number: number;
  result: MathResult | null;
  only: boolean;
}) {
  const { sheet, onChange, onRetry, add, remove, leave, go } = useDesk();
  const line = result?.line ?? null;
  const answer = result?.answer ?? null;
  const task = line?.kind === "task" || line?.kind === "defines" ? line.task : null;
  const proof = answer?.kind === "equal" && answer.is === true;
  const [open, setOpen] = useState<boolean | null>(null);
  const steps = !!task && !!answer && hasSteps(task, answer) !== null;
  // Two equal sides are all about the way from one to the other.
  const showing = steps && (open ?? proof);
  const place = placeOf(block.id);
  const ready = useField(place);
  const at = sheet.blocks.indexOf(block);
  const plot = line && plotFor(block, line, answer);
  const own = sheet.blocks[at + 1];
  const hasPlot = !!plot && own?.kind === "plot" && isPlotOf(own, plot, block.id);
  const menu = line
    ? askMenu(line, block.ask, (ask) =>
        onChange(replaceBlock(sheet, { ...block, ask })),
      )
    : [];
  const words = line && taskWords(line, block.ask);

  const chips = (steps || plot) && (
    <span className="fs-chips">
      {steps && (
        <button
          type="button"
          className="fs-button"
          aria-pressed={showing}
          onClick={() => setOpen(!showing)}
        >
          <ListOrdered aria-hidden />
          {t("Steps")}
        </button>
      )}
      {plot && (
        <button
          type="button"
          className="fs-button"
          aria-pressed={hasPlot}
          onClick={() =>
            hasPlot ? onChange(removeBlock(sheet, own!.id)) : add(plot, block.id)
          }
        >
          <ChartSpline aria-hidden />
          {t("Plot")}
        </button>
      )}
    </span>
  );
  return (
    <>
      <div className="fs-line">
        <span className="fs-number">{number}</span>
        <MathField
          value={block.tex}
          label={t("Formula {number}", { number })}
          placeholder={only ? "x^2-4=0" : ""}
          onReady={ready}
          onChange={(tex) =>
            onChange(replaceBlock(sheet, { ...block, tex }), `${block.id}:tex`)
          }
          onEnter={() => {
            const next = sheet.blocks[at + 1];
            if (next?.kind === "math" && !next.tex.trim()) go(placeOf(next.id));
            else if (block.tex.trim()) add(mathBlock(), hasPlot ? next!.id : block.id);
          }}
          onRemove={only ? undefined : () => remove(block.id)}
          onLeave={(way) => leave(place, way)}
        />
        <span className="fs-ask">
          {!task && chips}
          {menu.length ? (
            <button
              type="button"
              aria-haspopup="menu"
              onClick={(event) => {
                const { right, bottom } = event.currentTarget.getBoundingClientRect();
                showMenu({ x: right, y: bottom + 4, end: true, entries: menu });
              }}
            >
              {words ?? t("Choose")}
              <ChevronDown aria-hidden />
            </button>
          ) : (
            words
          )}
        </span>
      </div>
      {line?.kind === "problem" ? (
        <p className="fs-problem">
          {problemWords(line.problem)}
          {block.ask && (
            <button
              type="button"
              className="fs-link"
              onClick={() => onChange(replaceBlock(sheet, { ...block, ask: null }))}
            >
              {t("Let the formula decide")}
            </button>
          )}
        </p>
      ) : (
        task && (
          <div className="fs-answer" data-working={result?.working || undefined}>
            <span className="fs-answer-text" role="status">
              {answer ? (
                <AnswerLine
                  answer={answer}
                  asked={"tree" in task ? task.tree : undefined}
                  onRetry={onRetry}
                />
              ) : (
                <span className="fs-said fs-wait">{t("Working it out…")}</span>
              )}
            </span>
            {chips}
          </div>
        )
      )}
      {showing && task && answer && <StepsOf task={task} answer={answer} />}
    </>
  );
}

const isPlotOf = (own: PlotBlock, plot: PlotBlock, line: string): boolean =>
  own.of === line ||
  (own.of === null && plot.of === null && own.curves[0] === plot.curves[0]);

/** Asks for the steps when they are opened: most answers are never looked into. */
export function StepsOf({
  task,
  answer,
  solver: given,
}: {
  task: Parameters<Solver["steps"]>[0];
  answer: Parameters<Solver["steps"]>[1];
  /** Outside a sheet. */
  solver?: Solver;
}) {
  const desk = useContext(DeskContext);
  const solver = given ?? desk!.solver;
  const key = JSON.stringify([task, answer]);
  const [found, setFound] = useState<{ key: string; steps: Step[] | null } | null>(
    null,
  );
  useEffect(() => {
    let live = true;
    solver.steps(task, answer).then(
      (steps) => live && setFound({ key, steps }),
      () => live && setFound({ key, steps: null }),
    );
    return () => {
      live = false;
    };
    // The key holds all of both.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, solver]);
  const holds = answer.kind === "equal" ? answer.holds : [];
  if (found?.key !== key)
    return <p className="fs-steps fs-wait">{t("Writing out the steps…")}</p>;
  if (!found.steps?.length)
    return (
      <p className="fs-steps">
        {t("There are no steps to show for this one.")} <Holds holds={holds} />
      </p>
    );
  return <Steps steps={found.steps} holds={holds} />;
}

function PlotLine({ block, result }: { block: PlotBlock; result: Result | null }) {
  const { sheet, onChange, fresh, add } = useDesk();
  return (
    <Plot
      block={block}
      result={result?.kind === "plot" ? result : null}
      fresh={fresh === block.id && !block.curves.some((tex) => tex.trim())}
      onChange={(next, key) => onChange(replaceBlock(sheet, next), key)}
      onUse={(tex) => add(mathBlock(tex), block.id)}
    />
  );
}

function CheckLines({
  block,
  result,
}: {
  block: CheckBlock;
  result: CheckResult | null;
}) {
  const { sheet, onChange, remove, leave, add, go } = useDesk();
  const [hinted, setHinted] = useState<number | null>(null);
  const set = (lines: string[], key?: string) =>
    onChange(replaceBlock(sheet, { ...block, lines }), key);
  const { lines } = block;
  // Lines have no id of their own: these keep each field with its text.
  const [ids, setIds] = useState(() => lines.map((_, n) => n));
  const next = useRef(lines.length);
  if (ids.length !== lines.length) setIds(lines.map((_, n) => ids[n] ?? n + 1e6));

  const insert = (at: number) => {
    const own = [...ids];
    own.splice(at, 0, next.current++);
    setIds(own);
    set(lines.toSpliced(at, 0, ""));
    go(placeOf(block.id, at));
  };
  const drop = (at: number) => {
    if (lines.length === 1) return remove(block.id);
    setIds(ids.toSpliced(at, 1));
    set(lines.toSpliced(at, 1));
    go(placeOf(block.id, Math.max(0, at - 1)));
  };
  /** The number and tree of the last line above that says something. */
  const above = (at: number): Tree | null => {
    for (let n = at - 1; n >= 0; n--) {
      const one = result?.verdicts?.[n];
      if (one && "tree" in one) return one.tree;
    }
    return null;
  };

  return (
    <div className="fs-check">
      {lines.map((tex, n) => {
        const verdict = result?.verdicts?.[n];
        const wrong = isWrong(verdict) ? verdict : null;
        const before = above(n);
        const plot = wrong && before && plotOfBoth(before, wrong);
        return (
          <div key={ids[n] ?? n} data-wrong={wrong ? true : undefined}>
            <CheckLine
              place={placeOf(block.id, n)}
              tex={tex}
              number={n + 1}
              verdict={result?.working && !tex.trim() ? undefined : verdict}
              example={n === 0 && lines.length === 1}
              onChange={(own) =>
                set(
                  lines.map((old, at) => (at === n ? own : old)),
                  `${block.id}:${n}`,
                )
              }
              onEnter={() => {
                if (!tex.trim()) return;
                if (lines[n + 1] === "") go(placeOf(block.id, n + 1));
                else insert(n + 1);
              }}
              onRemove={() => drop(n)}
              onLeave={(way) => leave(placeOf(block.id, n), way)}
            />
            {verdict?.is === "problem" && (
              <p className="fs-problem">{problemWords(verdict.problem)}</p>
            )}
            {wrong && (
              <div className="fs-wrong">
                <p>{verdictWords(wrong, n + 1, before)}</p>
                {hinted === n && <p>{hintWords(wrong, n + 1)}</p>}
                <span className="fs-chips">
                  <button
                    type="button"
                    className="fs-button"
                    aria-pressed={hinted === n}
                    onClick={() => setHinted(hinted === n ? null : n)}
                  >
                    <Lightbulb aria-hidden />
                    {t("Give me a hint")}
                  </button>
                  {plot && (
                    <button
                      type="button"
                      className="fs-button"
                      onClick={() => add(plot, block.id)}
                    >
                      <ChartSpline aria-hidden />
                      {t("Show in a plot")}
                    </button>
                  )}
                </span>
              </div>
            )}
          </div>
        );
      })}
      {lines.at(-1)?.trim() && (
        <button type="button" className="fs-next" onClick={() => insert(lines.length)}>
          <span className="fs-number">{lines.length + 1}</span>
          {t("Next line")}
        </button>
      )}
    </div>
  );
}

/** Both lines as curves that are 0 where their equation is true. */
function plotOfBoth(before: Tree, wrong: Wrong): PlotBlock | null {
  // A matrix has no curve, and an integral only one when it is known.
  if (wrong.is === "resized" || (wrong.is === "differs" && wrong.of)) return null;
  const both = [before, wrong.tree];
  const all = new Set(both.flatMap(names));
  if (all.size !== 1) return null;
  const curves = both.map((tree) =>
    Array.isArray(tree) && tree[0] === "Equal"
      ? writeTex(
          parts(tree)[1] === 0 ? parts(tree)[0] : minus(parts(tree)[0], parts(tree)[1]),
        )
      : wrong.is === "differs"
        ? writeTex(tree)
        : null,
  );
  return curves.every((one) => one !== null) ? plotBlock(curves as string[]) : null;
}

function CheckLine({
  place,
  tex,
  number,
  verdict,
  example,
  ...events
}: {
  place: Place;
  tex: string;
  number: number;
  verdict: Verdict | undefined;
  example: boolean;
  onChange: (tex: string) => void;
  onEnter: () => void;
  onRemove: () => void;
  onLeave: (way: Way) => void;
}) {
  const ready = useField(place);
  return (
    <div className="fs-line">
      <span className="fs-number">{number}</span>
      <MathField
        value={tex}
        label={t("Line {number}", { number })}
        placeholder={example ? "x^2-6x+5=0" : ""}
        onReady={ready}
        {...events}
      />
      <span className="fs-ask">
        <VerdictSign verdict={verdict} />
      </span>
    </div>
  );
}

function VerdictSign({ verdict }: { verdict: Verdict | undefined }) {
  switch (verdict?.is) {
    case "given":
      return t("Given");
    case "right":
      return (
        <>
          {verdict.rounded && t("Rounded")}
          <Check className="is-good" role="img" aria-label={t("Right")} />
        </>
      );
    case "loses":
    case "adds":
    case "differs":
    case "resized":
      return <X className="is-bad" role="img" aria-label={t("Not right")} />;
    case "unknown":
      return t("We can’t check this one");
    default:
      return null;
  }
}
