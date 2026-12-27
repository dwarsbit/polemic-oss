import { t } from "@scholarkit/i18n";
import { Eraser, Undo2 } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import type { Point, Stroke } from "./recognize";

/** The drawing's own coordinates, whatever size the area has on the screen. */
export const SHEET = { width: 280, height: 176 };

/** Where on the sheet the pointer is. The sheet sits in the middle of the area. */
function place(area: DOMRect, event: { clientX: number; clientY: number }): Point {
  const scale = Math.min(area.width / SHEET.width, area.height / SHEET.height) || 1;
  const round = (value: number) => Math.round(value * 10) / 10;
  return [
    round(SHEET.width / 2 + (event.clientX - area.left - area.width / 2) / scale),
    round(SHEET.height / 2 + (event.clientY - area.top - area.height / 2) / scale),
  ];
}

const outline = (stroke: Stroke) =>
  // A tap is a line to where it is: a round dot.
  stroke.length === 1
    ? `M${stroke[0]!.join(" ")}h0`
    : `M${stroke.map((point) => point.join(" ")).join("L")}`;

/** The area to draw a symbol in, with a mouse, a pen or a finger. */
export function DrawingPad({
  strokes,
  done,
  onChange,
}: {
  strokes: Stroke[];
  /** The drawing served its purpose: the next line starts a new one. */
  done: boolean;
  onChange: (strokes: Stroke[]) => void;
}) {
  const [current, setCurrent] = useState<Stroke | null>(null);
  const pointer = useRef<number | null>(null);

  const start = (event: PointerEvent<SVGSVGElement>) => {
    // One line at a time: a hand resting on the screen draws nothing.
    if (pointer.current !== null || event.button !== 0) return;
    event.preventDefault();
    pointer.current = event.pointerId;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setCurrent([place(event.currentTarget.getBoundingClientRect(), event)]);
  };
  const go = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerId !== pointer.current) return;
    const area = event.currentTarget.getBoundingClientRect();
    // The browser hands over the points between two frames together.
    const between = event.nativeEvent.getCoalescedEvents?.() ?? [];
    const points = (between.length ? between : [event]).map((one) => place(area, one));
    setCurrent((stroke) => stroke && [...stroke, ...points]);
  };
  const stop = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    setCurrent(null);
    if (current) onChange([...(done ? [] : strokes), current]);
  };

  const kept = done && current ? [] : strokes;
  const empty = kept.length === 0;
  return (
    <div className="sk-symbols-pad" data-no-swipe>
      <svg
        role="img"
        aria-label={t("Drawing area")}
        viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
        onPointerDown={start}
        onPointerMove={go}
        onPointerUp={stop}
        onPointerCancel={stop}
      >
        {[...kept, ...(current ? [current] : [])].map((stroke, i) => (
          <path key={i} d={outline(stroke)} />
        ))}
      </svg>
      {empty && !current && (
        <p className="sk-symbols-hint">{t("Draw the symbol here")}</p>
      )}
      {!empty && (
        <div className="sk-symbols-tools">
          <button
            type="button"
            aria-label={t("Undo the last line")}
            title={t("Undo the last line")}
            onClick={() => onChange(strokes.slice(0, -1))}
          >
            <Undo2 aria-hidden />
          </button>
          <button
            type="button"
            aria-label={t("Clear the drawing")}
            title={t("Clear the drawing")}
            onClick={() => onChange([])}
          >
            <Eraser aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
