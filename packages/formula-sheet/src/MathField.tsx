import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { focusOn, isLoaded, loadField, typing, type Field } from "./field";
import { Tex } from "./Tex";

export type Way = "up" | "down";

export interface MathFieldProps {
  value: string;
  onChange: (latex: string) => void;
  /** What the field is, for a screen reader. */
  label: string;
  /** An example, as LaTeX. */
  placeholder?: string;
  onEnter?: () => void;
  /** Backspace in an empty field. */
  onRemove?: () => void;
  /** The arrow keys leave the field. */
  onLeave?: (way: Way) => void;
  onFocus?: () => void;
  /** Gets the field once it is there, and null when it goes. */
  onReady?: (field: Field | null) => void;
  autoFocus?: boolean;
}

/** A formula to type in. Until MathLive is there it shows the formula as it will look. */
export function MathField(props: MathFieldProps) {
  const { value, label, placeholder = "" } = props;
  const host = useRef<HTMLSpanElement>(null);
  const field = useRef<Field | null>(null);
  const now = useRef(props);
  const [ready, setReady] = useState(isLoaded);
  useLayoutEffect(() => {
    now.current = props;
  });

  useEffect(() => {
    if (ready) return;
    let live = true;
    void loadField().then(
      () => live && setReady(true),
      // The formula stays readable. The next field tries again.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [ready]);

  useLayoutEffect(() => {
    if (!ready || !host.current) return;
    const own = document.createElement("math-field") as Field;
    own.className = "fs-field";
    own.mathVirtualKeyboardPolicy = "auto";
    own.setValue(now.current.value, { silenceNotifications: true });
    // It has to be in the page before it takes these.
    host.current.replaceChildren(own);
    own.menuItems = [];
    // MathLive opens a place for the base, and log(100) would land in it.
    own.inlineShortcuts = { ...own.inlineShortcuts, log: "\\log" };
    field.current = own;

    const keys = (event: KeyboardEvent) => {
      const { onEnter, onRemove } = now.current;
      const plain =
        !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey;
      const act =
        event.key === "Enter" && plain && onEnter
          ? onEnter
          : event.key === "Backspace" && !own.value && !event.repeat
            ? onRemove
            : undefined;
      if (!act) return;
      event.preventDefault();
      event.stopPropagation();
      act();
    };
    const leave = (event: Event) => {
      const { direction } = (event as CustomEvent<{ direction: string }>).detail;
      if (direction !== "upward" && direction !== "downward") return;
      if (!now.current.onLeave) return;
      event.preventDefault();
      now.current.onLeave(direction === "upward" ? "up" : "down");
    };
    const input = () => now.current.onChange(own.value);
    const focus = () => {
      typing.is(own);
      now.current.onFocus?.();
    };
    own.addEventListener("keydown", keys, { capture: true });
    own.addEventListener("move-out", leave);
    own.addEventListener("input", input);
    own.addEventListener("focusin", focus);
    now.current.onReady?.(own);
    if (now.current.autoFocus) focusOn(own);
    return () => {
      now.current.onReady?.(null);
      typing.gone(own);
      own.remove();
      field.current = null;
    };
  }, [ready]);

  // Undo, or a change that came from elsewhere.
  useLayoutEffect(() => {
    const own = field.current;
    if (own && own.value !== value) own.setValue(value, { silenceNotifications: true });
  }, [value, ready]);
  useLayoutEffect(() => {
    const own = field.current;
    if (!own) return;
    own.setAttribute("aria-label", label);
    own.placeholder = placeholder;
  }, [label, placeholder, ready]);

  if (!ready)
    return (
      <span className="fs-field">
        <Tex latex={value} />
      </span>
    );
  // The field goes in here, outside React's own children.
  return <span ref={host} className="fs-host" />;
}
