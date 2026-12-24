import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { firstName } from "@scholarkit/collab";
import { t } from "@scholarkit/i18n";
import { collectAssetPaths } from "@/lib/assets";
import { diagramFigure, freeDiagramPath, isPlotPath, PLOT } from "@/lib/diagrams";
import { ensurePackages } from "@/lib/editor-figure";
import { errorText } from "@/lib/error-text";
import { useFormulaHere } from "@/lib/formula";
import { isWeb } from "@/lib/target";
import { readAsset, savePlot } from "@/lib/tauri";
import { useDiagramsStore } from "@/store/diagrams";
import { useFormulaStore, type OpenEquation } from "@/store/formula";
import { reportDiagram, usePresenceStore } from "@/store/presence";
import { usePreviewStore } from "@/store/preview";
import { useProjectStore } from "@/store/project";

/** The open project's folder or address. */
function projectDir(): string {
  const { project } = useProjectStore.getState();
  if (!project) throw new Error("No project is open.");
  return project.path;
}

/** Wider than the text column: a plot goes in as wide as the text. */
const PLOT_WIDTH = 640;
const AMS = /\\begin\{|\\(?:text|dfrac|tfrac|operatorname)\b/;

/**
 * What Formula does in a paper: the card under an equation, for whoever asks through
 * store/formula, and the dialog a plot is changed in, asked for through store/diagrams.
 */
export function FormulaEditor() {
  const equation = useFormulaStore((s) => s.equation);
  const request = useDiagramsStore((s) => s.request);
  const peers = usePresenceStore((s) => s.peers);

  const formula = useFormulaHere({
    read: async (path) => new TextDecoder().decode(await readAsset(projectDir(), path)),
    save: async (path, files) => {
      const { files: known, refreshFiles } = useProjectStore.getState();
      const target = path ?? freeDiagramPath(t("Plot"), collectAssetPaths(known), PLOT);
      try {
        await savePlot(projectDir(), target, files.svg, files.pdf());
      } catch (e) {
        throw new Error(errorText(e), { cause: e });
      }
      if (path) {
        useDiagramsStore.getState().saved();
        // The text is the same, so nothing else asks for a new PDF of the paper.
        const preview = usePreviewStore.getState();
        if (preview.autoCompile) void preview.compileNow();
      }
      await refreshFiles();
      return target;
    },
    // The desktop app asks from Rust, which doesn't know Formula yet.
    server: isWeb ? {} : null,
    tint: "#623e64",
    words: () => ({ add: t("Insert below"), note: t("Goes in as LaTeX") }),
    editing: (path) => {
      const peer = peers.find((peer) => peer.diagram === path);
      return peer ? firstName(peer.name) : null;
    },
    onEditing: reportDiagram,
    onProblem: (message) => usePreviewStore.getState().setNotice(message),
  });

  const edit = formula?.edit;
  useEffect(() => {
    if (!edit || !request || request === "new" || !isPlotPath(request.path)) return;
    useDiagramsStore.getState().open(null);
    edit(request.path);
  }, [request, edit]);

  if (!formula) return null;
  return (
    <>
      {equation && <EquationCard equation={equation} Card={formula.Card} />}
      {formula.dialog}
    </>
  );
}

type Formula = NonNullable<ReturnType<typeof useFormulaHere>>;

/** The card, under its equation or over it where there is more room. */
function EquationCard({
  equation,
  Card,
}: {
  equation: OpenEquation;
  Card: Formula["Card"];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = () => useFormulaStore.getState().show(null);

  const place = useCallback(() => {
    const card = ref.current;
    if (!card) return;
    const at = equation.place();
    card.style.visibility = at ? "visible" : "hidden";
    if (!at) return;
    const { offsetWidth: width, offsetHeight: height } = card;
    const under = at.bottom + 8;
    const over = at.top - height - 8;
    const top = under + height + 8 <= window.innerHeight || over < 8 ? under : over;
    card.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
    card.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - width - 8))}px`;
  }, [equation]);
  useLayoutEffect(() => {
    place();
    const watch = new ResizeObserver(place);
    watch.observe(ref.current!);
    window.addEventListener("resize", place);
    // The editor scrolls inside the window.
    window.addEventListener("scroll", place, true);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [place]);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);

  const onOutside = useEffectEvent(close);
  const onBack = useEffectEvent(() => equation.focus());
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const at = event.target as Element;
      // Menus open outside the card, and a click in one is no click elsewhere.
      if (!ref.current?.contains(at) && !at.closest(".sk-menu-layer")) onOutside();
    };
    // On the page, since a button that goes away takes the focus along.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      onOutside();
      onBack();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={t("Solve or plot")}
      tabIndex={-1}
      className="fixed z-40 max-h-[calc(100vh-1rem)] w-[min(35rem,calc(100vw-1rem))] overflow-y-auto rounded-xl border bg-card p-3 text-xs text-muted-foreground shadow-md outline-none"
    >
      <Card
        tex={equation.tex}
        above={equation.above}
        wanted
        onAdd={(latex) => {
          close();
          if (AMS.test(latex)) ensurePackages(["amsmath"]);
          equation.insert(equation.display(latex));
        }}
        onPlot={(path) => {
          close();
          ensurePackages(["graphicx"]);
          equation.insert(diagramFigure(path, t("Plot"), PLOT_WIDTH));
        }}
        onSheet={close}
      />
    </div>
  );
}
