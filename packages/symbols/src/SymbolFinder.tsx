import { t } from "@scholarkit/i18n";
import { LineSquiggle, Search } from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { DrawingPad, SHEET } from "./DrawingPad";
import { matches, search, type Offers } from "./find";
import { loadListing, loadModel, type Listing, type Sign } from "./load";
import type { Stroke } from "./recognize";
import { insertionOf, SYMBOLS, type TexSymbol } from "./symbols";

export interface SymbolFinderProps {
  onPick: (symbol: TexSymbol) => void;
  /** Which symbols the app can use; every one when left out. Keep it the same function. */
  offers?: Offers;
  /** Says which package a symbol needs. */
  packages?: boolean;
  /** Shows the drawing area at once, with what it finds beside it where there is room. */
  wide?: boolean;
  autoFocus?: boolean;
  /** What shows while nobody looks for anything. */
  children?: ReactNode;
}

interface Group {
  label?: string;
  symbols: number[];
}

/** Finds a symbol by its command, its name or a drawing of it. */
export function SymbolFinder({
  onPick,
  offers,
  packages = false,
  wide = false,
  autoFocus = false,
  children,
}: SymbolFinderProps) {
  const [query, setQuery] = useState("");
  const [drawing, setDrawing] = useState(wide);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [listing, setListing] = useState<Listing | null>(null);
  /** What the last drawing looked at can be. */
  const [likely, setLikely] = useState<Float32Array | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(0);
  /** A symbol was picked: what comes next is about another one. */
  const [done, setDone] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();

  const searching = query.trim() !== "";
  const drawn = drawing && !searching && strokes.length > 0;
  const needed = searching || drawing;

  useEffect(() => {
    if (!needed) return;
    let gone = false;
    // The recognizer comes along when the drawing area opens, ready for the first drawing.
    Promise.all([loadListing(), drawing ? loadModel() : null]).then(
      ([found]) => !gone && setListing(found),
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [needed, drawing, attempt]);

  useEffect(() => {
    if (strokes.length === 0) return;
    let gone = false;
    Promise.all([loadModel(), import("./recognize")]).then(
      ([model, { likelihoods, picture }]) => {
        if (gone) return;
        setLikely(likelihoods(model, picture(strokes, SHEET.width, SHEET.height)));
        setActive(0);
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [strokes, attempt]);

  const groups = useMemo((): Group[] => {
    if (!listing) return [];
    if (searching) return [{ symbols: search(query, listing, offers) }];
    if (!drawn || !likely) return [];
    const { best, others } = matches(likely, offers);
    return [
      { label: t("Best match"), symbols: best },
      { label: t("Looks a bit like it"), symbols: others },
    ];
  }, [listing, searching, query, drawn, likely, offers]);
  const found = groups.flatMap((group) => group.symbols);

  const pick = (symbol: TexSymbol) => {
    setDone(true);
    onPick(symbol);
  };

  const move = (to: number) => {
    setActive(to);
    list.current
      ?.querySelector(`[data-at="${to}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && searching) {
      event.preventDefault();
      event.stopPropagation();
      setQuery("");
      setActive(0);
      return;
    }
    if (found.length === 0) return;
    if (event.key === "ArrowDown") move(Math.min(active + 1, found.length - 1));
    else if (event.key === "ArrowUp") move(Math.max(active - 1, 0));
    else if (event.key === "Enter") pick(SYMBOLS[found[active]!]!);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  const draw = (next: Stroke[]) => {
    setStrokes(next);
    setDone(false);
    setQuery("");
    if (next.length === 0) setLikely(null);
  };

  let content: ReactNode = wide ? null : children;
  if (failed && (searching ? !listing : drawn && !(listing && likely))) {
    content = (
      <p className="sk-symbols-note">
        {t("The symbols couldn’t load. Check your connection.")}{" "}
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setAttempt(attempt + 1);
          }}
        >
          {t("Try again")}
        </button>
      </p>
    );
  } else if (found.length > 0 && listing) {
    let at = 0;
    content = (
      <div
        ref={list}
        id={`${id}-list`}
        role="listbox"
        aria-label={t("Symbols found")}
        className="sk-symbols-found"
      >
        {groups.map((group, i) => (
          <div key={i} role="group" aria-label={group.label}>
            {group.label && group.symbols.length > 0 && (
              <div className="sk-symbols-label" aria-hidden>
                {group.label}
              </div>
            )}
            {group.symbols.map((index) => {
              const place = at++;
              return (
                <Row
                  key={index}
                  id={`${id}-${place}`}
                  at={place}
                  symbol={SYMBOLS[index]!}
                  name={listing.names[index]!}
                  sign={listing.signs[index]!}
                  active={place === active}
                  packages={packages}
                  onPick={pick}
                />
              );
            })}
          </div>
        ))}
      </div>
    );
  } else if (searching && listing) {
    content = (
      <p className="sk-symbols-note">
        {t("Nothing found. Try another word, or draw the symbol.")}
      </p>
    );
  }

  return (
    <div className="sk-symbols">
      <div className="sk-symbols-body" data-wide={wide || undefined}>
        <div className="sk-symbols-ask">
          <div className="sk-symbols-bar">
            <label className="sk-symbols-field">
              <Search aria-hidden />
              <input
                type="text"
                role="combobox"
                autoFocus={autoFocus}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                value={query}
                placeholder={t("Search symbols")}
                aria-label={t("Search symbols")}
                aria-expanded={found.length > 0}
                aria-controls={`${id}-list`}
                aria-activedescendant={found.length > 0 ? `${id}-${active}` : undefined}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                // Coming back for another symbol types over the last search.
                onFocus={(event) => event.target.select()}
                onKeyDown={onKeyDown}
              />
            </label>
            {!wide && (
              <button
                type="button"
                className="sk-symbols-draw"
                aria-pressed={drawing}
                aria-label={t("Draw a symbol")}
                title={t("Draw a symbol")}
                onClick={() => {
                  setDrawing(!drawing);
                  draw([]);
                }}
              >
                <LineSquiggle aria-hidden />
              </button>
            )}
          </div>
          {drawing && <DrawingPad strokes={strokes} done={done} onChange={draw} />}
        </div>
        <div className="sk-symbols-results">{content}</div>
      </div>
    </div>
  );
}

function Row({
  id,
  at,
  symbol,
  name,
  sign,
  active,
  packages,
  onPick,
}: {
  id: string;
  at: number;
  symbol: TexSymbol;
  name: string;
  sign: Sign;
  active: boolean;
  packages: boolean;
  onPick: (symbol: TexSymbol) => void;
}) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={active}
      data-at={at}
      className="sk-symbols-row"
      // The caret stays where the symbol goes.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onPick(symbol)}
    >
      <SignOf sign={sign} />
      <span className="sk-symbols-text">
        <code>{insertionOf(symbol).text}</code>
        <span>{name}</span>
        {packages && symbol.package && <span>{symbol.package}</span>}
      </span>
    </div>
  );
}

/** Room for a sign, and the size of a hundredth of a point in it, both in pixels. */
const ROOM = { width: 30, height: 26 };
const UNIT = 0.02;

function SignOf({ sign: [width, height, path] }: { sign: Sign }) {
  const unit = Math.min(UNIT, ROOM.width / width, ROOM.height / height);
  return (
    <span className="sk-symbols-sign">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width * unit}
        height={height * unit}
        aria-hidden
      >
        <path d={path} />
      </svg>
    </span>
  );
}
