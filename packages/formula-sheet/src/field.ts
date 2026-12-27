// MathLive, loaded when the first formula shows, and what we use of its field.

export type Field = HTMLElement & {
  value: string;
  position: number;
  lastOffset: number;
  readOnly: boolean;
  placeholder: string;
  menuItems: unknown[];
  inlineShortcuts: Record<string, unknown>;
  mathVirtualKeyboardPolicy: string;
  setValue: (latex: string, options?: { silenceNotifications?: boolean }) => void;
  insert: (
    latex: string,
    options?: { focus?: boolean; selectionMode?: string; format?: string },
  ) => boolean;
  hasFocus: () => boolean;
};

let loading: Promise<unknown> | null = null;
let loaded = false;
export const isLoaded = () => loaded;

export const loadField = (): Promise<unknown> =>
  (loading ??= import("mathlive").then(
    (module) => {
      // The fonts are KaTeX's, which the app has already. There are no sounds.
      module.MathfieldElement.fontsDirectory = null;
      module.MathfieldElement.soundsDirectory = null;
      loaded = true;
      return module;
    },
    (error: unknown) => {
      loading = null;
      throw error;
    },
  ));

/**
 * Puts the cursor in a field. MathLive's own focus() waits a moment and gives up when the field
 * that had the cursor lets go meanwhile, so what someone types goes to the wrong one.
 */
export function focusOn(field: Field) {
  const sink = field.shadowRoot?.querySelector<HTMLElement>('[part="keyboard-sink"]');
  if (sink) sink.focus();
  else field.focus();
}

/** The field someone typed in last, for the keys under the page. */
let last: Field | null = null;
export const typing = {
  is: (field: Field) => {
    last = field;
  },
  gone: (field: Field) => {
    if (last === field) last = null;
  },
  insert: (latex: string): boolean => {
    if (!last?.isConnected) return false;
    last.insert(latex, { focus: true, selectionMode: "placeholder", format: "latex" });
    // Inserting this way tells nobody.
    last.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  },
};
