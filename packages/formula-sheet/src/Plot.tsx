import {
  alongOf,
  areasIn,
  axisOf,
  canShade,
  extraOf,
  firstShade,
  isDrawn,
  isShown,
  numberIn,
  numberText,
  pathRange,
  picture,
  plainOf,
  pointsOf,
  runsOf,
  slidersOf,
  withoutCurve,
  writeName,
  type Axis,
  type Curve,
  type Extra,
  type PlotBlock,
  type PlotResult,
  type Table,
  type Shade,
  type Slider,
} from "@scholarkit/formula";
import { t, tn } from "@scholarkit/i18n";
import { short, type Picture, type Point } from "@scholarkit/plots";
import {
  ChartArea,
  ChartScatter,
  Maximize,
  Plus,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { MathField } from "./MathField";
import { ColorSign, colorOf, Pick } from "./Pick";
import { Points } from "./Points";
import { Tex } from "./Tex";
import { problemWords } from "./words";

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
  const {
    width,
    height,
    area,
    x,
    y,
    zero,
    areas,
    lines,
    dots,
    marks,
    notes,
    toX,
    toY,
  } = own;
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
      <g clipPath={`url(#${clip})`}>
        {areas.map(({ color, rings }, n) => (
          <path
            key={n}
            className="fs-shade"
            fill={colorOf(color)}
            d={rings.map((ring) => `${pathOf(ring)}Z`).join("")}
          />
        ))}
      </g>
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
        {lines.map(({ color, dashed, pieces }, n) => (
          <path
            key={n}
            className="fs-curve"
            data-dashed={dashed || undefined}
            stroke={colorOf(color)}
            d={pieces.map(pathOf).join("")}
          />
        ))}
      </g>
      {dots.map(({ color, at, open }, n) => (
        <circle
          key={n}
          className="fs-dot"
          data-open={open || undefined}
          style={{ "--fs-own": colorOf(color) } as React.CSSProperties}
          cx={at.x}
          cy={at.y}
          r={open ? 3.75 : 4.5}
        />
      ))}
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
      {notes.map(({ at, text }, n) => (
        <text
          key={n}
          className="fs-point-label"
          x={at.x}
          y={at.y + 4}
          textAnchor="middle"
        >
          {text}
        </text>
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
  /** Puts a function on the sheet, as LaTeX. */
  onUse?: (tex: string) => void;
  onFocus?: () => void;
}

export function Plot({
  block,
  result,
  onChange,
  fresh,
  height,
  onUse,
  onFocus,
}: PlotProps) {
  const [frame, width] = useWidth();
  const [open, setOpen] = useState(fresh ?? false);
  const curves = result?.curves ?? block.curves.map(() => null);
  const own = picture(
    block,
    { curves, marks: result?.marks ?? [], fitted: result?.fitted ?? null },
    { width, height: height ?? Math.round(Math.min(340, Math.max(220, width * 0.4))) },
  );
  const fitted = result?.fitted?.kind === "fit" ? result.fitted : null;
  const moving = alongOf(curves) !== null || fitted !== null;
  const axis = alongOf(curves) ?? fitted?.by ?? axisOf(curves);
  const { table } = block;
  const legend = [
    ...curves.flatMap((curve, at) =>
      isDrawn(curve) ? [{ at, tex: block.curves[at], dot: false }] : [],
    ),
    ...(table && isShown(block, { curves: [], marks: [] })
      ? [{ at: curves.length, tex: writeName(table.y), dot: true }]
      : []),
    ...(fitted ? [{ at: curves.length + 1, tex: fitted.tex, dot: false }] : []),
  ];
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
        {!isShown(block, { curves, marks: [] }) && !open && (
          <p className="fs-plot-empty">{t("No curve yet")}</p>
        )}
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
      {!open && legend.length > 1 && (
        <ul className="fs-legend">
          {legend.map(({ at, tex, dot }) => (
            <li key={at}>
              <ColorSign at={at} dot={dot} />
              <Tex latex={tex} />
            </li>
          ))}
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
        <Settings
          block={block}
          result={result}
          sight={[own.x.from, own.x.to]}
          onChange={change}
          onUse={onUse}
          onFocus={onFocus}
        />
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
function describe(block: PlotBlock, { x, y, marks, notes }: Picture): string {
  const points = block.table ? pointsOf(block.table).length : 0;
  const curves = block.curves.filter((one) => one.trim()).join(", ");
  const range = t("Plot of {curves}, from {from} to {to} and from {low} to {high}.", {
    curves: curves || t("nothing yet"),
    from: short(x.from, x.to - x.from),
    to: short(x.to, x.to - x.from),
    low: short(y.from, y.to - y.from),
    high: short(y.to, y.to - y.from),
  });
  return [
    range,
    ...(points
      ? [tn(points, "With {count} measured point.", "With {count} measured points.")]
      : []),
    ...(marks.length
      ? [t("Marked: {points}.", { points: marks.map(({ label }) => label).join("; ") })]
      : []),
    ...(notes.length
      ? [
          t("Shaded area: {areas}.", {
            areas: notes.map(({ text }) => text).join("; "),
          }),
        ]
      : []),
  ].join(" ");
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
    const value = numberIn(typed ?? "");
    if (value !== null) onAt(value);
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
  sight,
  onChange,
  onUse,
  onFocus,
}: {
  block: PlotBlock;
  result: PlotResult | null;
  /** What the axis shows now. */
  sight: [number, number];
  onChange: (part: Partial<PlotBlock>, key?: string) => void;
  onUse?: ((tex: string) => void) | undefined;
  onFocus?: (() => void) | undefined;
}) {
  const { curves } = block;
  const set = (all: string[], key?: string) => onChange({ curves: all }, key);
  const setExtra = (n: number, extra: Extra, key?: string) =>
    onChange(
      { extras: curves.map((_, at) => (at === n ? extra : extraOf(block, at))) },
      key,
    );
  const all = curves.map((_, n) => result?.curves[n] ?? null);
  const runs = runsOf(block, all);
  const areas = areasIn(block, all);
  const setShade = (n: number, shade: Shade | null, key?: string) =>
    setExtra(n, { ...extraOf(block, n), shade }, key);
  // A field's own text is its key: taking one out leaves the others as they are.
  const [ids, setIds] = useState(() => curves.map((_, n) => n));
  const next = useRef(curves.length);
  useEffect(() => {
    if (ids.length !== curves.length) setIds(curves.map(() => next.current++));
  }, [ids.length, curves]);
  return (
    <div className="fs-plot-settings">
      {block.table && (
        <Points
          table={block.table}
          fitted={result?.fitted ?? null}
          color={curves.length}
          onChange={(table, key) => onChange({ table }, key)}
          onRemove={() =>
            onChange({ table: null, curves: curves.length ? curves : [""] })
          }
          onUse={onUse}
          onFocus={onFocus}
        />
      )}
      {curves.map((tex, n) => {
        const own = result?.curves[n];
        return (
          <div key={ids[n] ?? `new-${n}`} className="fs-plot-item">
            <div className="fs-plot-curve">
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
              {canShade(runs[n]) && (
                <button
                  type="button"
                  className="fs-button"
                  aria-pressed={!!extraOf(block, n).shade}
                  onClick={() =>
                    setShade(
                      n,
                      extraOf(block, n).shade ? null : firstShade(block, all, n, sight),
                    )
                  }
                >
                  <ChartArea aria-hidden />
                  {t("Shade")}
                </button>
              )}
              {(curves.length > 1 || block.table) && (
                <button
                  type="button"
                  className="fs-icon"
                  title={t("Remove this curve")}
                  aria-label={t("Remove this curve")}
                  onClick={() => {
                    setIds(ids.filter((_, at) => at !== n));
                    onChange(withoutCurve(block, n));
                  }}
                >
                  <X aria-hidden />
                </button>
              )}
            </div>
            {own?.kind === "path" && own.by !== null && (
              <PathEnds
                path={own}
                by={own.by}
                range={extraOf(block, n).range}
                onChange={(range) =>
                  setExtra(n, { ...extraOf(block, n), range }, `range-${n}`)
                }
              />
            )}
            {canShade(runs[n]) && (
              <ShadeFields
                shade={extraOf(block, n).shade}
                area={areas.get(n) ?? null}
                others={runs.flatMap((run, at) =>
                  at !== n && canShade(run)
                    ? [{ at, tex: curves[at], name: nameOf(all[at], at) }]
                    : [],
                )}
                onChange={(shade, key) => setShade(n, shade, key && `${key}-${n}`)}
              />
            )}
          </div>
        );
      })}
      <div className="fs-plot-adds">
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
        {!block.table && (
          <button
            type="button"
            className="fs-button is-quiet"
            onClick={() =>
              onChange({
                table: tableFor(all),
                // A curve that nobody typed makes room.
                ...(curves.some((tex) => tex.trim()) ? {} : { curves: [], extras: [] }),
              })
            }
          >
            <ChartScatter aria-hidden />
            {t("Add points")}
          </button>
        )}
      </div>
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

/** An empty table, called after what the curves are about. */
function tableFor(curves: (Curve | null)[]): Table {
  const x = alongOf(curves) ?? "x";
  const of = curves.find((curve) => curve?.kind === "curve" && curve.of !== null);
  const y = of?.kind === "curve" && of.of && of.of !== x ? of.of : "y";
  return { x, y, rows: [], fit: null };
}

/** What a curve is called in a list: its formula when that is short. */
function nameOf(curve: Curve | null, n: number): string {
  const plain = curve?.kind === "curve" ? plainOf(curve.tree) : null;
  return plain && plain.length < 24 ? plain : t("Curve {number}", { number: n + 1 });
}

/** What the shade of a curve goes down to, and from where to where. */
function ShadeFields({
  shade,
  area,
  others,
  onChange,
}: {
  shade: Shade | null;
  area: string | null;
  /** The curves it can go down to. */
  others: Array<{ at: number; tex: string; name: string }>;
  onChange: (shade: Shade | null, key?: string) => void;
}) {
  if (!shade) return null;
  const { to } = shade;
  const down = others.find(({ at }) => at === to);
  return (
    <div className="fs-ends">
      {t("Down to")}
      <Pick
        label={t("What the shade goes down to: {name}", {
          name: down ? down.name : t("The axis"),
        })}
        entries={[
          {
            label: t("The axis"),
            checked: to === null,
            onSelect: () => onChange({ ...shade, to: null }),
          },
          ...others.map(({ at, name }) => ({
            label: name,
            icon: <ColorSign at={at} />,
            checked: at === to,
            onSelect: () => onChange({ ...shade, to: at }),
          })),
          "separator",
          { label: t("No shading"), onSelect: () => onChange(null) },
        ]}
      >
        {down ? (
          <>
            <ColorSign at={down.at} />
            <Tex latex={down.tex} />
          </>
        ) : (
          t("The axis")
        )}
      </Pick>
      <Ends
        range={[shade.from, shade.till]}
        labels={[t("from"), t("to")]}
        onChange={(range) =>
          range && onChange({ ...shade, from: range[0], till: range[1] }, "shade")
        }
      />
      {area !== null && <output>{t("Area {area}", { area })}</output>}
    </div>
  );
}

/** Where a path starts and ends: t from 0 to 2π. */
function PathEnds({
  path,
  by,
  range,
  onChange,
}: {
  path: Extract<Curve, { kind: "path" }>;
  by: string;
  range: Extra["range"];
  onChange: (range: Extra["range"]) => void;
}) {
  const [from, to] = pathRange(path);
  return (
    <div className="fs-ends">
      <Tex latex={writeName(by)} />
      <Ends
        range={range}
        labels={[t("from"), t("to")]}
        auto={[numberText(from), numberText(to)]}
        onChange={onChange}
      />
    </div>
  );
}

/** Two numbers to type. Without both, or the wrong way round, it is null. */
function Ends({
  range,
  labels,
  auto = ["", ""],
  onChange,
}: {
  range: [number, number] | null;
  labels: [from: string, to: string];
  /** What it is while nobody typed anything. */
  auto?: [from: string, to: string];
  onChange: (range: [number, number] | null) => void;
}) {
  const textOf = (end: 0 | 1) => (range ? numberText(range[end], 6) : "");
  /** √2 shows as 1.41421, and stays √2 until someone types there. */
  const valueOf = (text: string, end: 0 | 1) =>
    range && text === textOf(end) ? range[end] : numberIn(text.trim() || auto[end]);
  const [typed, setTyped] = useState<[string, string]>([textOf(0), textOf(1)]);
  const [seen, setSeen] = useState(range);
  // Zooming, or undo.
  if (range !== seen) {
    setSeen(range);
    if (range?.[0] !== valueOf(typed[0], 0) || range?.[1] !== valueOf(typed[1], 1))
      setTyped([textOf(0), textOf(1)]);
  }
  const change = (next: [string, string]) => {
    setTyped(next);
    // One end that is left alone keeps what it was by itself.
    const [from, to] = [valueOf(next[0], 0), valueOf(next[1], 1)];
    const isOwn = next.some((text) => text.trim());
    onChange(isOwn && from !== null && to !== null && from < to ? [from, to] : null);
  };
  return ([0, 1] as const).map((end) => (
    <label key={end}>
      {labels[end]}
      <input
        // Letters too, for π.
        inputMode="text"
        value={typed[end]}
        placeholder={auto[end]}
        onChange={(event) =>
          change(end ? [typed[0], event.target.value] : [event.target.value, typed[1]])
        }
      />
    </label>
  ));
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
  return (
    <fieldset className="fs-axis-fields">
      <legend>{name}</legend>
      <Ends
        range={axis.range}
        labels={[t("Start"), t("End")]}
        auto={[t("auto"), t("auto")]}
        onChange={(range) => onChange({ ...axis, range })}
      />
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
