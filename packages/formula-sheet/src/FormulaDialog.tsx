import type { Sheet, Solver } from "@scholarkit/formula";
import { t } from "@scholarkit/i18n";
import { Redo2, Undo2 } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { plotFiles, shownPlot, type PlotFiles } from "./plot-files";
import { SheetView } from "./SheetView";
import { useHistory } from "./use-history";
import { useResults } from "./use-results";

export interface FormulaDialogProps {
  sheet: Sheet;
  /** The plot is in the document already, and this changes it. */
  existing?: boolean;
  /** Someone else who has the same plot open: the last to save would win. */
  editing?: string | null;
  solver: Solver;
  /** The color of the first curve in the saved picture. */
  tint: string;
  /** Keeps the plot. The dialog closes when it is kept, and shows why when it isn't. */
  onSave: (files: PlotFiles, sheet: Sheet) => Promise<void>;
  onClose: () => void;
}

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** A whole sheet over the document. What goes back into the document is its plot. */
export function FormulaDialog({
  sheet: first,
  existing = false,
  editing,
  solver,
  tint,
  onSave,
  onClose,
}: FormulaDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { now: sheet, change, undo, redo, canUndo, canRedo } = useHistory(first);
  const { results, retry } = useResults(sheet, solver);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const plot = shownPlot(sheet, results);

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    // A phone's math keys have to be over the dialog too.
    const keyboard = (
      window as { mathVirtualKeyboard?: { container: HTMLElement | null } }
    ).mathVirtualKeyboard;
    if (!keyboard) return;
    const before = keyboard.container;
    keyboard.container = element;
    return () => {
      keyboard.container = before;
    };
  }, []);

  useEffect(() => {
    if (!canUndo) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [canUndo]);

  const save = async () => {
    if (!plot || saving) return;
    setSaving(true);
    setProblem(null);
    setLeaving(false);
    try {
      await onSave(await plotFiles(sheet, plot.block, plot.result, tint), sheet);
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      setSaving(false);
    }
  };
  const cancel = () => {
    if (saving) return;
    if (canUndo) setLeaving(true);
    else onClose();
  };

  // Before the fields, which have a history of their own.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(isMac() ? event.metaKey : event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    const act =
      key === "z"
        ? event.shiftKey
          ? redo
          : undo
        : key === "y" && !isMac()
          ? redo
          : key === "s"
            ? () => void save()
            : null;
    if (!act) return;
    event.preventDefault();
    event.stopPropagation();
    act();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, []);

  return (
    <dialog
      ref={dialog}
      className="fs fs-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
      // Keys typed here are the dialog's, not the page's behind it.
      onKeyDown={(event) => event.stopPropagation()}
    >
      <header className="fs-dialog-bar">
        <h2 id={titleId}>{existing ? t("Edit plot") : t("Sheet")}</h2>
        <span className="fs-dialog-note" role="status">
          {leaving
            ? t("Discard your changes?")
            : (problem ??
              (editing
                ? t(
                    "{name} is editing this plot too. The last one to save replaces the other’s changes.",
                    { name: editing },
                  )
                : plot
                  ? null
                  : t("Add a plot to put it in your document.")))}
        </span>
        {leaving ? (
          <>
            <button
              type="button"
              className="fs-button"
              autoFocus
              onClick={() => setLeaving(false)}
            >
              {t("Keep editing")}
            </button>
            <button type="button" className="fs-button is-bad" onClick={onClose}>
              {t("Discard")}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="fs-icon"
              title={t("Undo")}
              aria-label={t("Undo")}
              disabled={!canUndo}
              onClick={undo}
            >
              <Undo2 aria-hidden />
            </button>
            <button
              type="button"
              className="fs-icon"
              title={t("Redo")}
              aria-label={t("Redo")}
              disabled={!canRedo}
              onClick={redo}
            >
              <Redo2 aria-hidden />
            </button>
            <button type="button" className="fs-button" onClick={cancel}>
              {t("Cancel")}
            </button>
            <button
              type="button"
              className="fs-button is-primary"
              disabled={!plot || saving}
              onClick={() => void save()}
            >
              {saving ? t("Saving…") : existing ? t("Save plot") : t("Add plot")}
            </button>
          </>
        )}
      </header>
      <SheetView
        sheet={sheet}
        onChange={change}
        solver={solver}
        results={results}
        onRetry={retry}
        autoFocus
      />
    </dialog>
  );
}
