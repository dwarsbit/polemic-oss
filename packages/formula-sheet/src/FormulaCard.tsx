import {
  answerTex,
  checkBlock,
  hasSteps,
  isShown,
  mathBlock,
  newSheet,
  writeName,
  writeTex,
  type Answer,
  type Ask,
  type MathResult,
  type PlotBlock,
  type Results,
  type Sheet,
  type Solver,
  type Tree,
} from "@scholarkit/formula";
import { t } from "@scholarkit/i18n";
import { rich } from "@scholarkit/i18n/react";
import { showMenu } from "@scholarkit/menu";
import { ChartSpline, ChevronDown, Copy, ListChecks, ListOrdered } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AnswerLine, orTex } from "./Answer";
import { askMenu } from "./asks";
import { Plot } from "./Plot";
import { plotFiles, type PlotFiles } from "./plot-files";
import { plotFor } from "./plots";
import { StepsOf } from "./SheetView";
import { Tex } from "./Tex";
import { useResults } from "./use-results";
import { problemWords, taskWords } from "./words";

export interface FormulaCardProps {
  /** The equation as LaTeX. */
  tex: string;
  /** The formulas before it in the text, in their order. What they define counts. */
  above: string[];
  /** It was opened to ask something, so it also says when Formula can do nothing. */
  wanted?: boolean;
  solver: Solver;
  tint: string;
  /** What goes into the document, such as Add below. */
  words: { add: string; note?: string };
  onAdd: (latex: string) => void;
  onAddPlot?: (files: PlotFiles, sheet: Sheet) => void;
  /** Opens a sheet with the same formulas, in the dialog. */
  onSheet?: (sheet: Sheet) => void;
}

/** More than this far back says little about the equation at hand. */
const MOST_ABOVE = 30;
/** Someone who is typing isn't done yet. */
const PAUSE_MS = 350;

/** What Formula can do with an equation in a text, for the popover under it. */
export function FormulaCard({
  tex,
  above,
  wanted = false,
  solver,
  tint,
  words,
  onAdd,
  onAddPlot,
  onSheet,
}: FormulaCardProps) {
  const [settled, setSettled] = useState(tex);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(tex), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [tex]);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [asked, setAsked] = useState(false);
  const [showing, setShowing] = useState<"plot" | "steps" | null>(null);
  const [copied, setCopied] = useState(false);
  const before = above.slice(-MOST_ABOVE).join("\n");

  const sheet = useMemo(
    () =>
      newSheet("", [
        ...before
          .split("\n")
          .filter(Boolean)
          .map((one) => mathBlock(one)),
        mathBlock(plainTex(settled), ask),
      ]),
    [before, settled, ask],
  );
  const block = sheet.blocks.at(-1)! as ReturnType<typeof mathBlock>;
  // Only what someone asks for goes to the server.
  const own = useMemo<Solver>(
    () =>
      asked
        ? solver
        : { ...solver, answer: (task, signal) => solver.answer(task, signal, true) },
    [asked, solver],
  );
  const { results, retry } = useResults(sheet, own);
  const result = results.get(block.id) as MathResult | undefined;
  const line = result?.line ?? null;
  const answer = result?.answer ?? null;

  // “So x = 1” somewhere above doesn't make x² = x + 6 a question about 1.
  const filled =
    line?.kind === "task" &&
    line.task.do === "equal" &&
    !ask &&
    !line.unknowns.length &&
    line.used.length
      ? (["x", "y", "z", "t"].find((name) => line.used.includes(name)) ?? line.used[0])
      : null;
  if (filled) setAsk({ do: "solve", name: filled });

  if (!settled.trim()) return null;
  if (!line || filled)
    return <p className="fs-card fs-wait">{t("Reading the formula…")}</p>;
  if (line.kind === "problem" || line.kind === "empty")
    return line.kind === "problem" && (wanted || line.problem.why !== "unsupported") ? (
      <div className="fs-card">
        <p className="fs-card-quiet">{problemWords(line.problem)}</p>
      </div>
    ) : null;

  const task = line.kind === "drawn" ? null : line.task;
  const plot = plotFor(block, line, answer);
  const needed = () => neededFor(sheet, results);
  const withPlot = (last: PlotBlock) => {
    const own = needed();
    return { ...own, blocks: [...own.blocks, last] };
  };
  const steps = !!task && !!answer && hasSteps(task, answer) !== null;
  const menu = askMenu(line, ask, (next) => {
    setAsk(next);
    setAsked(true);
    setShowing(null);
  });
  const given =
    line.kind === "task" ? line.used.map((name) => valueOf(name, sheet, results)) : [];
  const written =
    asked && answer && !result?.working ? resultTex(block.tex, answer) : null;
  const checkSteps = () => {
    const own = needed();
    const steps = checkBlock([...linesOf(tex), ""]);
    onSheet?.({ ...own, blocks: [...own.blocks.slice(0, -1), steps] });
  };

  return (
    <div className="fs-card">
      <div className="fs-chips">
        {task && (
          <span className="fs-split">
            <button
              type="button"
              className="fs-button is-primary"
              onClick={() => {
                setAsked(true);
                setShowing(null);
              }}
            >
              {taskWords(line, ask)}
            </button>
            {menu.length > 1 && (
              <button
                type="button"
                className="fs-button is-primary"
                title={t("Do something else with it")}
                aria-label={t("Do something else with it")}
                aria-haspopup="menu"
                onClick={(event) => {
                  const { left, bottom } = event.currentTarget.getBoundingClientRect();
                  showMenu({ x: left, y: bottom + 4, entries: menu });
                }}
              >
                <ChevronDown aria-hidden />
              </button>
            )}
          </span>
        )}
        {plot && (
          <button
            type="button"
            className="fs-button"
            aria-pressed={showing === "plot"}
            onClick={() => setShowing(showing === "plot" ? null : "plot")}
          >
            <ChartSpline aria-hidden />
            {t("Plot")}
          </button>
        )}
        {steps && (
          <button
            type="button"
            className="fs-button"
            aria-pressed={showing === "steps"}
            onClick={() => {
              setAsked(true);
              setShowing(showing === "steps" ? null : "steps");
            }}
          >
            <ListOrdered aria-hidden />
            {t("Steps")}
          </button>
        )}
        {onSheet && (
          <>
            <button type="button" className="fs-button" onClick={checkSteps}>
              <ListChecks aria-hidden />
              {t("Check my steps")}
            </button>
            <button
              type="button"
              className="fs-button is-quiet fs-card-open"
              onClick={() => onSheet(plot ? withPlot(plot) : needed())}
            >
              {t("Open as a sheet")}
            </button>
          </>
        )}
      </div>
      {(asked || showing) && given.some(Boolean) && (
        <p className="fs-card-quiet">
          {rich(
            "With <0>{values}</0> from the text above",
            [(c) => <Tex latex={String(c)} />],
            {
              values: given.filter(Boolean).join(",\\;"),
            },
          )}
        </p>
      )}
      {asked && task && (
        <div className="fs-card-answer" data-working={result?.working || undefined}>
          <span className="fs-answer-text" role="status">
            {answer && !result?.working ? (
              <AnswerLine
                answer={answer}
                asked={"tree" in task ? task.tree : undefined}
                onRetry={retry}
              />
            ) : (
              <span className="fs-said fs-wait">{t("Working it out…")}</span>
            )}
          </span>
        </div>
      )}
      {showing === "steps" && task && answer && (
        <StepsOf task={task} answer={answer} solver={own} />
      )}
      {showing === "plot" && plot && (
        <PlotCard
          key={before + settled}
          sheet={withPlot(plot)}
          solver={own}
          tint={tint}
          onAdd={onAddPlot}
          add={words.add}
        />
      )}
      {written && showing !== "plot" && (
        <div className="fs-card-foot">
          {words.note && <span className="fs-card-quiet">{words.note}</span>}
          <button
            type="button"
            className="fs-button"
            onClick={() =>
              void navigator.clipboard.writeText(written).then(
                () => setCopied(true),
                () => {},
              )
            }
          >
            <Copy aria-hidden />
            {copied ? t("Copied") : t("Copy")}
          </button>
          <button
            type="button"
            className="fs-button is-primary"
            onClick={() => onAdd(written)}
          >
            {words.add}
          </button>
        </div>
      )}
    </div>
  );
}

/** The plot in the card, with its slider, before it goes into the text. */
function PlotCard({
  sheet: first,
  solver,
  tint,
  add,
  onAdd,
}: {
  sheet: Sheet;
  solver: Solver;
  tint: string;
  add: string;
  onAdd: FormulaCardProps["onAddPlot"];
}) {
  const [sheet, setSheet] = useState(first);
  const { results } = useResults(sheet, solver);
  const block = sheet.blocks.at(-1)!;
  if (block.kind !== "plot") return null;
  const found = results.get(block.id);
  const result = found?.kind === "plot" ? found : null;
  return (
    <>
      <Plot
        block={block}
        result={result}
        height={220}
        onChange={(next) =>
          setSheet({ ...sheet, blocks: [...sheet.blocks.slice(0, -1), next] })
        }
      />
      {onAdd && (
        <div className="fs-card-foot">
          <button
            type="button"
            className="fs-button is-primary"
            disabled={!result || !isShown(block, result)}
            onClick={async () =>
              result && onAdd(await plotFiles(sheet, block, result, tint), sheet)
            }
          >
            {add}
          </button>
        </div>
      )}
    </>
  );
}

/** What a paper adds to a formula and Formula doesn't read: labels, tags and alignment. */
export const plainTex = (tex: string): string => {
  const plain = tex
    .replace(/(?<!\\)%.*$/gm, "")
    .replace(/\\(?:label|tag|ref|eqref)\*?\{[^}]*\}/g, "")
    .replace(/\\(?:nonumber|notag|displaystyle|textstyle|quad|qquad)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(?<!\\)[.,;]$/, "");
  // Cases and matrices keep their columns.
  return /\\begin\{/.test(plain) ? plain : plain.replace(/(?<!\\)&/g, "").trim();
};

/** The lines of work that is written under each other. */
export const linesOf = (tex: string): string[] =>
  (/\\begin\{(?!aligned|align|split|gathered)/.test(tex)
    ? [tex]
    : tex.split(/\\\\(?:\[[^\]]*\])?/)
  )
    .map((line) =>
      plainTex(
        line.replace(/\\(?:begin|end)\{(?:aligned|align|split|gathered)\*?\}/g, ""),
      ),
    )
    .filter(Boolean);

/** The answer as it goes into a text: with what was asked in front, when that reads well. */
function resultTex(tex: string, answer: Answer): string | null {
  const written = answerTex(answer);
  if (!written) return null;
  const { exact, approx } = written;
  const number = approx && approx !== exact ? ` \\approx ${approx}` : "";
  return orTex(
    answer.kind === "value" ? `${tex} = ${exact}${number}` : `${exact}${number}`,
  );
}

/** The equation with only the lines above that say something about a name in it. */
export function neededFor(sheet: Sheet, results: Results): Sheet {
  const bare = (tex: string) => tex.replace(/[{}\s]/g, "");
  const kept = sheet.blocks.slice(-1);
  for (const block of sheet.blocks.slice(0, -1).toReversed()) {
    const own = results.get(block.id);
    if (block.kind !== "math" || own?.kind !== "math") continue;
    const { line, answer } = own;
    const says =
      line?.kind === "defines"
        ? [line.name]
        : answer?.kind === "solutions" && answer.found.length === 1
          ? answer.names
          : [];
    const below = kept
      .map((one) => (one.kind === "math" ? bare(one.tex) : ""))
      .join(" ");
    if (says.some((name) => below.includes(bare(writeName(name))))) kept.unshift(block);
  }
  return { ...sheet, blocks: kept };
}

/** A name's value on the lines above: k = 5. */
function valueOf(name: string, sheet: Sheet, results: Results): string | null {
  const say = (tree: Tree) => `${writeName(name)}=${writeTex(tree)}`;
  for (const block of sheet.blocks.slice(0, -1).toReversed()) {
    const own = results.get(block.id);
    if (own?.kind !== "math") continue;
    const { line, answer } = own;
    if (line?.kind === "defines" && line.name === name) return say(line.tree);
    if (answer?.kind === "solutions" && answer.found.length === 1) {
      const at = answer.names.indexOf(name);
      if (at >= 0) return say(answer.found[0][at]);
    }
  }
  return null;
}
