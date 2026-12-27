import {
  FITS,
  MOST_ROWS,
  numberIn,
  numberText,
  rowsIn,
  writeName,
  type Fitted,
  type Table,
} from "@scholarkit/formula";
import { t, tn } from "@scholarkit/i18n";
import { ArrowDown, X } from "lucide-react";
import { useRef, useState } from "react";
import { MathField } from "./MathField";
import { ColorSign, Pick } from "./Pick";
import { Tex } from "./Tex";
import { problemWords } from "./words";

type Rows = Table["rows"];
type Fit = NonNullable<Table["fit"]>;

const fitName = (kind: Fit["kind"]): string => {
  switch (kind) {
    case "line":
      return t("Straight line");
    case "parabola":
      return t("Parabola");
    case "exponential":
      return t("Exponential function");
    case "power":
      return t("Power function");
    case "own":
      return t("Own formula");
  }
};

/** Rows without anything in them at the end are only there to type in. */
function trimmed(rows: Rows): Rows {
  const last = rows.findLastIndex((row) => row.some((cell) => cell.trim()));
  return rows.slice(0, last + 1);
}

/** The measured points of a plot: a table to type or paste them in, and what to fit to them. */
export function Points({
  table,
  fitted,
  color,
  onChange,
  onRemove,
  onUse,
  onFocus,
}: {
  table: Table;
  fitted: Fitted | null;
  /** That of the points. */
  color: number;
  onChange: (table: Table, key?: string) => void;
  onRemove: () => void;
  /** Puts the fitted function on the sheet. */
  onUse?: ((tex: string) => void) | undefined;
  onFocus?: (() => void) | undefined;
}) {
  const { fit } = table;
  const setFit = (next: Fit | null, key?: string) =>
    onChange({ ...table, fit: next }, key);
  return (
    <section className="fs-points" aria-label={t("Points")}>
      <header>
        <ColorSign at={color} dot />
        <b>{t("Points")}</b>
        <span>{t("Type them, or paste two columns")}</span>
        <button
          type="button"
          className="fs-icon"
          title={t("Remove the points")}
          aria-label={t("Remove the points")}
          onClick={onRemove}
        >
          <X aria-hidden />
        </button>
      </header>
      <Cells table={table} onChange={onChange} />
      <div className="fs-fit">
        <div>
          {t("Fit")}
          <Pick
            label={t("Fit: {name}", { name: fit ? fitName(fit.kind) : t("None") })}
            entries={[
              { label: t("None"), checked: !fit, onSelect: () => setFit(null) },
              "separator",
              ...FITS.map((kind) => ({
                label: fitName(kind),
                checked: fit?.kind === kind,
                onSelect: () =>
                  setFit({ kind, tex: fit?.tex ?? "", start: fit?.start ?? {} }),
              })),
            ]}
          >
            {fit ? fitName(fit.kind) : t("None")}
          </Pick>
        </div>
        {fit?.kind === "own" && (
          <MathField
            value={fit.tex}
            label={t("Own formula")}
            placeholder={`a\\,e^{-k${writeName(table.x)}}+c`}
            autoFocus={!fit.tex}
            onFocus={onFocus}
            onChange={(tex) => setFit({ ...fit, tex }, "fit")}
          />
        )}
        {fit && fitted && (
          <Outcome
            fitted={fitted}
            fit={fit}
            onStart={(start) => setFit({ ...fit, start }, "start")}
            onUse={onUse}
          />
        )}
      </div>
    </section>
  );
}

/** Only a perfect fit is 1. */
const r2Text = (r2: number): string =>
  String(r2 > 1 - 1e-10 ? 1 : Math.min(0.9999, Number(r2.toFixed(4)))).replace(
    "-",
    "−",
  );

function Outcome({
  fitted,
  fit,
  onStart,
  onUse,
}: {
  fitted: Fitted;
  fit: Fit;
  onStart: (start: Fit["start"]) => void;
  onUse?: ((tex: string) => void) | undefined;
}) {
  if (fitted.kind === "problem")
    return <p className="fs-problem">{problemWords(fitted.problem)}</p>;
  if (fitted.kind === "few")
    return (
      <p>
        {tn(
          fitted.wants,
          "This needs at least {count} point.",
          "This needs at least {count} points with different values in the first column.",
        )}
      </p>
    );
  const names = fitted.open.map((one) => (typeof one === "string" ? one : one.name));
  // A poor fit may have looked in the wrong place.
  const isPoor = fitted.kind === "none" || (fitted.r2 !== null && fitted.r2 < 0.9);
  const starts = names.length > 0 && (isPoor || Object.keys(fit.start).length > 0);
  return (
    <>
      {fitted.kind === "fit" ? (
        <>
          <Tex latex={fitted.tex} />
          {fitted.r2 !== null && <p>R² = {r2Text(fitted.r2)}</p>}
        </>
      ) : (
        <p className="fs-problem">
          {names.length
            ? t("We found no numbers that work. Say below where to start looking.")
            : t("This one can’t go through these points.")}
        </p>
      )}
      {starts && (
        <fieldset className="fs-ends">
          <legend>{t("Start from")}</legend>
          {names.map((name) => (
            <StartField
              key={name}
              name={name}
              value={fit.start[name] ?? null}
              onChange={(value) => {
                const { [name]: _, ...others } = fit.start;
                onStart(value === null ? others : { ...others, [name]: value });
              }}
            />
          ))}
        </fieldset>
      )}
      {fitted.kind === "fit" && onUse && (
        <button type="button" className="fs-button" onClick={() => onUse(fitted.tex)}>
          <ArrowDown aria-hidden />
          {t("Use on the sheet")}
        </button>
      )}
    </>
  );
}

function StartField({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const [typed, setTyped] = useState(value === null ? "" : numberText(value, 6));
  return (
    <label>
      <Tex latex={writeName(name)} />
      <input
        aria-label={t("Start value of {name}", { name })}
        value={typed}
        placeholder={t("auto")}
        onChange={(event) => {
          setTyped(event.target.value);
          onChange(numberIn(event.target.value));
        }}
      />
    </label>
  );
}

/** How many rows are there to type in at first. */
const FIRST_ROWS = 4;

function Cells({
  table,
  onChange,
}: {
  table: Table;
  onChange: (table: Table, key?: string) => void;
}) {
  const body = useRef<HTMLTableSectionElement>(null);
  const { rows } = table;
  const shown = Math.min(MOST_ROWS, Math.max(FIRST_ROWS, rows.length + 1));
  const setRows = (next: Rows, key?: string) =>
    onChange({ ...table, rows: trimmed(next) }, key);
  const all = (count: number): Rows =>
    Array.from({ length: Math.max(count, rows.length) }, (_, n) => rows[n] ?? ["", ""]);
  const withCell = (at: number, column: 0 | 1, text: string): Rows =>
    all(at + 1).map((row, n) =>
      n !== at ? row : column ? [row[0], text] : [text, row[1]],
    );
  const go = (row: number, column: number) =>
    body.current?.rows[row]?.querySelectorAll("input")[column]?.focus();

  /** Puts what was copied from a table in its place, over what is there. */
  const paste = (at: number, column: 0 | 1, text: string): boolean => {
    const found = rowsIn(text);
    if (!found) return false;
    const isOne = found.every(([, second]) => !second);
    const next = all(at + found.length);
    found.forEach(([first, second], n) => {
      const [x, y] = next[at + n];
      next[at + n] = !isOne ? [first, second] : column ? [x, first] : [first, y];
    });
    setRows(next.slice(0, MOST_ROWS));
    return true;
  };

  return (
    <div className="fs-cells">
      <table>
        <thead>
          <tr>
            {(["x", "y"] as const).map((one) => (
              <th key={one} scope="col">
                <NameField
                  name={table[one]}
                  label={one === "x" ? t("Name of column 1") : t("Name of column 2")}
                  onChange={(name) =>
                    onChange({ ...table, [one]: name }, `name-${one}`)
                  }
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody ref={body}>
          {Array.from({ length: shown }, (_, n) => (
            <tr key={n}>
              {([0, 1] as const).map((column) => {
                const text = rows[n]?.[column] ?? "";
                return (
                  <td key={column}>
                    <input
                      inputMode="text"
                      aria-label={t("{name}, row {number}", {
                        name: column ? table.y : table.x,
                        number: n + 1,
                      })}
                      aria-invalid={
                        (text.trim() !== "" && numberIn(text) === null) || undefined
                      }
                      value={text}
                      maxLength={40}
                      autoFocus={rows.length === 0 && n === 0 && column === 0}
                      onChange={(event) =>
                        setRows(
                          withCell(n, column, event.target.value),
                          `cell-${n}-${column}`,
                        )
                      }
                      onPaste={(event) => {
                        if (paste(n, column, event.clipboardData.getData("text/plain")))
                          event.preventDefault();
                      }}
                      onKeyDown={(event) => {
                        const by = { Enter: 1, ArrowDown: 1, ArrowUp: -1 }[event.key];
                        if (!by) return;
                        event.preventDefault();
                        go(n + by, column);
                      }}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The letter above a column. It keeps the old one until the new one can be used. */
function NameField({
  name,
  label,
  onChange,
}: {
  name: string;
  label: string;
  onChange: (name: string) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      value={typed ?? name}
      maxLength={12}
      onFocus={(event) => event.target.select()}
      onChange={({ target: { value } }) => {
        setTyped(value);
        if (/^[A-Za-z]\w*$/.test(value)) onChange(value);
      }}
      onBlur={() => setTyped(null)}
    />
  );
}
