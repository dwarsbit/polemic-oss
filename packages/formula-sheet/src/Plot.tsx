import {
  alongOf,
  axisOf,
  picture,
  short,
  slidersOf,
  writeName,
  type Axis,
  type Picture,
  type PlotBlock,
  type PlotResult,
  type Point,
  type Slider,
} from "@scholarkit/formula";
import { t } from "@scholarkit/i18n";
import { Maximize, Plus, SlidersHorizontal, X, ZoomIn, ZoomOut } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { MathField } from "./MathField";
import { Tex } from "./Tex";
import { problemWords } from "./words";

/** How many colors the CSS has: --fs-1 to --fs-6. */
const COLORS = 6;
export const colorOf = (curve: number): string => `var(--fs-${(curve % COLORS) + 1})`;

const pathOf = (points: Point[]): string =>
  points
    .map(({ x, y }, n) => `${n ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join("");

/** The curves on their axes, in the colors of the page. */
export function PlotPicture({
  picture: own,
  label,
}: {
  picture: Picture;
  label: string;
}) {
  const clip = useId();
  const { width, height, area, x, y, zero, lines, marks, toX, toY } = own;
  return (
    <svg
      className="fs-picture"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={label}
    >
      <clipPath id={clip}>
        <rect
          x={area.left}
          y={area.top}
          width={Math.max(0, area.right - area.left)}
          height={Math.max(0, area.bottom - area.top)}
        />
      </clipPath>
      {y.ticks.map(({ at, label: text }) => (
        <g key={at}>
          <path className="fs-grid" d={`M${area.left} ${toY(at)}H${area.right}`} />
          <text x={area.left - 8} y={toY(at) + 4} textAnchor="end">
            {text}
          </text>
        </g>
      ))}
      {zero.y !== null && (
        <path className="fs-axis" d={`M${area.left} ${zero.y}H${area.right}`} />
      )}
      {zero.x !== null && (
        <path className="fs-axis" d={`M${zero.x} ${area.top}V${area.bottom}`} />
      )}
      {x.ticks.map(({ at, label: text }) => (
        <text key={at} x={toX(at)} y={area.bottom + 18} textAnchor="middle">
          {text}
        </text>
      ))}
      {x.label && (
        <text x={area.right} y={area.bottom + 36} textAnchor="end">
          {x.label}
        </text>
      )}
      {y.label && (
        <text x={4} y={14}>
          {y.label}
        </text>
      )}
      <g clipPath={`url(#${clip})`}>
        {lines.map(({ curve, dashed, pieces }) => (
          <path
            key={curve}
            className="fs-curve"
            data-dashed={dashed || undefined}
            stroke={colorOf(curve)}
            d={pieces.map(pathOf).join("")}
          />
        ))}
      </g>
      {/* From the point to both axes, unless there are too many to follow. */}
      {marks.length <= 2 &&
        marks.map(({ at }, n) => (
          <path
            key={n}
            className="fs-guide"
            d={`M${at.x} ${zero.y ?? area.bottom}V${at.y}H${zero.x ?? area.left}`}
          />
        ))}
      {marks.map(({ at, label: text, left }, n) => (
        <g key={n}>
          <circle className="fs-point" cx={at.x} cy={at.y} r={5} />
          {marks.length <= 6 && (
            <text
              className="fs-point-label"
              x={at.x + (left ? -11 : 11)}
              y={at.y - 9}
              textAnchor={left ? "end" : "start"}
            >
              {text}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

/** How wide an element is, kept up with. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () =>
      setWidth(Math.max(240, Math.round(element.clientWidth) || 720));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

export interface PlotProps {
  block: PlotBlock;
  result: PlotResult | null;
  /** Without it the plot can only be looked at. */
  onChange?: (block: PlotBlock, key?: string) => void;
  /** Starts with its settings open, to type the first curve. */
  fresh?: boolean;
  height?: number;
  onFocus?: () => void;
}

export function Plot({ block, result, onChange, fresh, height, onFocus }: PlotProps) {
  const [frame, width] = useWidth();
  const [open, setOpen] = useState(fresh ?? false);
  const curves = result?.curves ?? block.curves.map(() => null);
  const own = picture(block, curves, result?.marks ?? [], {
    width,
    height: height ?? Math.round(Math.min(340, Math.max(220, width * 0.4))),
  });
  const axis = axisOf(curves);
  const shown = curves.filter((curve) => curve?.kind === "curve");
  const moving = alongOf(curves) !== null;
  const change = (part: Partial<PlotBlock>, key?: string) =>
    onChange?.({ ...block, ...part }, key && `${block.id}:${key}`);

  /** The part of the axis in sight, larger or smaller around its middle. */
  const zoom = (by: number) => {
    const { from, to } = own.x;
    const [middle, half] = [(from + to) / 2, ((to - from) / 2) * by];
    if (half > 1e-6 && half < 1e9)
      change(
        {
          x: {
            ...block.x,
            range: [tidy(middle - half, half), tidy(middle + half, half)],
          },
        },
        "zoom",
      );
  };

  return (
    <div className="fs-plot">
      <div ref={frame} className="fs-plot-frame">
        <Drag
          picture={own}
          onRange={
            onChange && ((range) => change({ x: { ...block.x, range } }, "drag"))
          }
        >
          <PlotPicture picture={own} label={describe(block, own)} />
        </Drag>
        {!shown.length && !open && <p className="fs-plot-empty">{t("No curve yet")}</p>}
        {onChange && (
          <div className="fs-plot-tools">
            <button
              type="button"
              className="fs-icon"
              title={t("Zoom out")}
              aria-label={t("Zoom out")}
              onClick={() => zoom(1.5)}
            >
              <ZoomOut aria-hidden />
            </button>
            <button
              type="button"
              className="fs-icon"
              title={t("Zoom in")}
              aria-label={t("Zoom in")}
              onClick={() => zoom(1 / 1.5)}
            >
              <ZoomIn aria-hidden />
            </button>
            {(block.x.range || block.y.range) && (
              <button
                type="button"
                className="fs-icon"
                title={t("Show everything")}
                aria-label={t("Show everything")}
                onClick={() =>
                  change({
                    x: { ...block.x, range: null },
                    y: { ...block.y, range: null },
                  })
                }
              >
                <Maximize aria-hidden />
              </button>
            )}
            <button
              type="button"
              className="fs-icon"
              aria-pressed={open}
              title={t("Curves and axes")}
              aria-label={t("Curves and axes")}
              onClick={() => setOpen(!open)}
            >
              <SlidersHorizontal aria-hidden />
            </button>
          </div>
        )}
      </div>
      {!open && shown.length > 1 && (
        <ul className="fs-legend">
          {curves.map((curve, n) =>
            curve?.kind === "curve" ? (
              <li key={n}>
                <i style={{ background: colorOf(n) }} />
                <Tex latex={block.curves[n]} />
              </li>
            ) : null,
          )}
        </ul>
      )}
      {onChange && moving && (
        <Row
          name={axis}
          from={own.x.from}
          to={own.x.to}
          at={
            block.point ??
            result?.marks.find((x) => x >= own.x.from && x <= own.x.to) ??
            null
          }
          onAt={(point) => change({ point }, "point")}
          onClear={block.point === null ? undefined : () => change({ point: null })}
        />
      )}
      {onChange &&
        slidersOf(block, curves).map((slider) => (
          <Row
            key={slider.name}
            {...slider}
            onAt={(at) =>
              change(
                { sliders: withSlider(slidersOf(block, curves), { ...slider, at }) },
                slider.name,
              )
            }
          />
        ))}
      {open && onChange && (
        <Settings block={block} result={result} onChange={change} onFocus={onFocus} />
      )}
    </div>
  );
}

const withSlider = (all: Slider[], one: Slider): Slider[] =>
  all.map((old) =>
    old.name === one.name
      ? // A number typed outside the slider makes it longer.
        { ...one, from: Math.min(one.from, one.at), to: Math.max(one.to, one.at) }
      : old,
  );

/** Round enough for the size of what is in sight. */
const tidy = (value: number, size: number): number =>
  Number(value.toFixed(Math.min(12, Math.max(0, 3 - Math.floor(Math.log10(size))))));

/** What a screen reader says for the picture. */
function describe(block: PlotBlock, { x, y, marks }: Picture): string {
  const curves = block.curves.filter((one) => one.trim()).join(", ");
  const range = t("Plot of {curves}, from {from} to {to} and from {low} to {high}.", {
    curves: curves || t("nothing yet"),
    from: short(x.from, x.to - x.from),
    to: short(x.to, x.to - x.from),
    low: short(y.from, y.to - y.from),
    high: short(y.to, y.to - y.from),
  });
  return marks.length
    ? `${range} ${t("Marked: {points}.", { points: marks.map(({ label }) => label).join("; ") })}`
    : range;
}

/** Drags the picture along its axis. */
function Drag({
  picture: own,
  onRange,
  children,
}: {
  picture: Picture;
  onRange?: ((range: [number, number]) => void) | undefined;
  children: ReactNode;
}) {
  const start = useRef<{ x: number; from: number; to: number; moved: boolean } | null>(
    null,
  );
  if (!onRange) return <div>{children}</div>;
  return (
    <div
      className="fs-drag"
      onPointerDown={(event) => {
        // A finger scrolls the page.
        if (event.button !== 0 || event.pointerType === "touch") return;
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = {
          x: event.clientX,
          from: own.x.from,
          to: own.x.to,
          moved: false,
        };
      }}
      onPointerMove={(event) => {
        const from = start.current;
        if (!from) return;
        const by = event.clientX - from.x;
        if (!from.moved && Math.abs(by) < 4) return;
        from.moved = true;
        const size = from.to - from.from;
        const shift = (by / (own.area.right - own.area.left)) * size;
        onRange([tidy(from.from - shift, size), tidy(from.to - shift, size)]);
      }}
      onPointerUp={() => (start.current = null)}
      onPointerCancel={() => (start.current = null)}
    >
      {children}
    </div>
  );
}

/** A name with a slider and its value, which can be typed too. */
function Row({
  name,
  from,
  to,
  at,
  onAt,
  onClear,
}: {
  name: string;
  from: number;
  to: number;
  at: number | null;
  onAt: (at: number) => void;
  onClear?: (() => void) | undefined;
}) {
  const span = to - from;
  const text = at === null ? "" : short(at, span);
  const [typed, setTyped] = useState<string | null>(null);
  const label = t("Value of {name}", { name });
  const share = at === null ? 0 : Math.min(1, Math.max(0, (at - from) / span));
  const done = () => {
    const value = Number((typed ?? "").trim().replace("−", "-").replace(",", "."));
    if (typed?.trim() && Number.isFinite(value)) onAt(value);
    else if (typed !== null) onClear?.();
    setTyped(null);
  };
  return (
    <div className="fs-slider">
      <Tex latex={writeName(name)} />
      <input
        type="range"
        min={from}
        max={to}
        step={span / 400}
        value={at ?? from}
        aria-label={label}
        data-none={at === null || undefined}
        style={{ "--fs-share": `${share * 100}%` } as React.CSSProperties}
        onChange={(event) => onAt(tidy(Number(event.target.value), span / 10))}
      />
      <input
        className="fs-slider-value"
        inputMode="decimal"
        aria-label={label}
        value={typed ?? text}
        placeholder="–"
        onChange={(event) => setTyped(event.target.value)}
        onBlur={done}
        onKeyDown={(event) => event.key === "Enter" && done()}
      />
    </div>
  );
}

const MOST_CURVES = 6;

/** Which curves, and what the axes show. */
function Settings({
  block,
  result,
  onChange,
  onFocus,
}: {
  block: PlotBlock;
  result: PlotResult | null;
  onChange: (part: Partial<PlotBlock>, key?: string) => void;
  onFocus?: (() => void) | undefined;
}) {
  const { curves } = block;
  const set = (all: string[], key?: string) => onChange({ curves: all }, key);
  // A field's own text is its key: taking one out leaves the others as they are.
  const [ids, setIds] = useState(() => curves.map((_, n) => n));
  const next = useRef(curves.length);
  useEffect(() => {
    if (ids.length !== curves.length) setIds(curves.map(() => next.current++));
  }, [ids.length, curves]);
  return (
    <div className="fs-plot-settings">
      {curves.map((tex, n) => {
        const own = result?.curves[n];
        return (
          <div key={ids[n] ?? `new-${n}`} className="fs-plot-curve">
            <i style={{ background: colorOf(n) }} />
            <div>
              <MathField
                value={tex}
                label={t("Curve {number}", { number: n + 1 })}
                placeholder="x^2-4"
                autoFocus={!tex && n === curves.length - 1}
                onFocus={onFocus}
                onChange={(latex) =>
                  set(
                    curves.map((old, at) => (at === n ? latex : old)),
                    `curve-${n}`,
                  )
                }
                onEnter={() => {
                  if (tex.trim() && curves.length < MOST_CURVES) {
                    setIds([...ids, next.current++]);
                    set([...curves, ""]);
                  }
                }}
              />
              {own?.kind === "problem" && (
                <p className="fs-problem">
                  {own.problem.why === "unsupported"
                    ? t("This can’t be drawn. Write a function, such as x² − 4.")
                    : problemWords(own.problem)}
                </p>
              )}
            </div>
            {curves.length > 1 && (
              <button
                type="button"
                className="fs-icon"
                title={t("Remove this curve")}
                aria-label={t("Remove this curve")}
                onClick={() => {
                  setIds(ids.filter((_, at) => at !== n));
                  set(curves.filter((_, at) => at !== n));
                }}
              >
                <X aria-hidden />
              </button>
            )}
          </div>
        );
      })}
      {curves.length < MOST_CURVES && (
        <button
          type="button"
          className="fs-button is-quiet"
          onClick={() => {
            setIds([...ids, next.current++]);
            set([...curves, ""]);
          }}
        >
          <Plus aria-hidden />
          {t("Add a curve")}
        </button>
      )}
      <AxisFields
        name={t("Horizontal")}
        axis={block.x}
        onChange={(x) => onChange({ x }, "x")}
        example={t("minutes")}
      />
      <AxisFields
        name={t("Vertical")}
        axis={block.y}
        onChange={(y) => onChange({ y }, "y")}
        example="°C"
      />
    </div>
  );
}

function AxisFields({
  name,
  axis,
  example,
  onChange,
}: {
  name: string;
  axis: Axis;
  example: string;
  onChange: (axis: Axis) => void;
}) {
  const [from, setFrom] = useState(axis.range ? String(axis.range[0]) : "");
  const [to, setTo] = useState(axis.range ? String(axis.range[1]) : "");
  const [seen, setSeen] = useState(axis.range);
  // Zooming, or undo.
  if (axis.range !== seen) {
    setSeen(axis.range);
    if (axis.range?.[0] !== number(from) || axis.range?.[1] !== number(to)) {
      setFrom(axis.range ? String(axis.range[0]) : "");
      setTo(axis.range ? String(axis.range[1]) : "");
    }
  }
  const range = (one: string, other: string) => {
    const [a, b] = [number(one), number(other)];
    onChange({ ...axis, range: a !== null && b !== null && a < b ? [a, b] : null });
  };
  return (
    <fieldset className="fs-axis-fields">
      <legend>{name}</legend>
      <label>
        {t("Start")}
        <input
          inputMode="decimal"
          value={from}
          placeholder={t("auto")}
          onChange={(event) => {
            setFrom(event.target.value);
            range(event.target.value, to);
          }}
        />
      </label>
      <label>
        {t("End")}
        <input
          inputMode="decimal"
          value={to}
          placeholder={t("auto")}
          onChange={(event) => {
            setTo(event.target.value);
            range(from, event.target.value);
          }}
        />
      </label>
      <label className="is-wide">
        {t("Label")}
        <input
          value={axis.label}
          maxLength={60}
          placeholder={example}
          onChange={(event) => onChange({ ...axis, label: event.target.value })}
        />
      </label>
    </fieldset>
  );
}

function number(text: string): number | null {
  const value = Number(text.trim().replace("−", "-").replace(",", "."));
  return text.trim() && Number.isFinite(value) ? value : null;
}
