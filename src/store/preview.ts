import { compiled, projectOpened } from "@/lib/activation";
import { errorText } from "@/lib/error-text";
import { create } from "zustand";
import {
  cancelCompile,
  compileProject,
  getPdf,
  setPreviewZoom,
  type CompileError,
  type CompileIssue,
  type CompileProgress,
  type TexEngine,
} from "@/lib/tauri";
import { currentText } from "@/lib/project-texts";
import {
  findTableProblems,
  wideTableIssues,
  type TableProblem,
} from "@/lib/table-problems";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";
import { t } from "@scholarkit/i18n";

export type PreviewStatus = "idle" | "compiling" | "ok" | "error";

export interface ScrollTarget {
  page: number;
  x: number;
  y: number;
}

// Bumped when the project changes: a run that started for another
// project must not apply its result.
let compileGeneration = 0;
// latexmk runs one at a time (they share the build folder); a request
// during a run queues a single follow-up run. A compile with Polemic
// still running is stopped instead of awaited: the follow-up replaces it.
let inFlight: Promise<void> | null = null;
let queued: Promise<void> | null = null;

/** Where a compile with Polemic is, with when it reached that state (Date.now()). */
export interface CompileWait extends CompileProgress {
  since: number;
}

interface PreviewState {
  status: PreviewStatus;
  /** While compiling with Polemic: waiting in line or running. Null otherwise. */
  progress: CompileWait | null;
  pdfBytes: Uint8Array | null;
  error: string | null;
  /** What kind of failure `error` is, for the actions shown with it. */
  errorKind: CompileError["kind"] | null;
  issues: CompileIssue[];
  /** Tables of the last compile that don't fit the page. */
  tables: TableProblem[];
  log: string | null;
  /** The engine of the last finished compile. */
  engine: TexEngine | null;
  /** A transient message about a preview action (sync, open), shown
   *  over the PDF without replacing the compile state. */
  notice: string | null;
  setNotice: (notice: string | null) => void;
  scrollTarget: ScrollTarget | null;
  scrollVersion: number;
  zoom: number;
  setZoom: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  /** Back to 100%. */
  resetZoom: () => void;
  autoCompile: boolean;
  toggleAutoCompile: () => void;
  setAutoCompile: (value: boolean) => void;
  requestScroll: (target: ScrollTarget) => void;
  compileNow: () => Promise<void>;
  /** A different project (or none) is open: drop the old PDF and
   *  results, and discard any run still going for the previous one. */
  resetForProject: () => void;
}

function adjustZoom(set: (partial: { zoom: number }) => void, zoom: number) {
  set({ zoom });
  void setPreviewZoom(zoom);
}

export const usePreviewStore = create<PreviewState>((set) => ({
  status: "idle",
  progress: null,
  pdfBytes: null,
  error: null,
  errorKind: null,
  issues: [],
  tables: [],
  log: null,
  engine: null,
  notice: null,
  setNotice: (notice) => set({ notice }),
  scrollTarget: null,
  scrollVersion: 0,
  zoom: 1,
  setZoom: (zoom) => set({ zoom }),
  zoomIn: () => adjustZoom(set, Math.min(usePreviewStore.getState().zoom + 0.25, 3)),
  zoomOut: () => adjustZoom(set, Math.max(usePreviewStore.getState().zoom - 0.25, 0.5)),
  resetZoom: () => adjustZoom(set, 1),
  autoCompile: true,
  toggleAutoCompile: () => set((state) => ({ autoCompile: !state.autoCompile })),
  setAutoCompile: (value) => set({ autoCompile: value }),
  requestScroll: (target) =>
    set((state) => ({ scrollTarget: target, scrollVersion: state.scrollVersion + 1 })),
  resetForProject: () => {
    compileGeneration++;
    projectOpened();
    void cancelCompile().catch(() => {});
    set({
      status: "idle",
      progress: null,
      pdfBytes: null,
      error: null,
      errorKind: null,
      issues: [],
      tables: [],
      log: null,
      engine: null,
      notice: null,
      scrollTarget: null,
    });
  },
  compileNow: (): Promise<void> => {
    if (inFlight !== null) {
      void cancelCompile().catch(() => {});
      queued ??= inFlight.then((): Promise<void> => {
        queued = null;
        return usePreviewStore.getState().compileNow();
      });
      return queued;
    }
    inFlight = runCompile(set).finally(() => {
      inFlight = null;
    });
    // Stopped for a newer compile: this one is done when that is, so its issues are the newest.
    return inFlight.then(() => queued ?? undefined);
  },
}));

async function runCompile(
  set: (partial: Partial<PreviewState>) => void,
): Promise<void> {
  const { project, mainFile, activeFile, buffers } = useProjectStore.getState();
  if (!project || !mainFile) {
    set({
      status: "error",
      error: t("No project with a main .tex file is open."),
      errorKind: "failed",
      issues: [],
      tables: [],
      log: null,
    });
    return;
  }
  // The texts this run compiles: the log's line numbers count in them, not in
  // what is typed meanwhile.
  const texts = { ...buffers };
  if (activeFile !== null) texts[activeFile] = useEditorStore.getState().content;
  const generation = compileGeneration;
  const before = usePreviewStore.getState().status;
  set({ status: "compiling", progress: null, notice: null });
  const onProgress = (next: CompileProgress) => {
    if (generation !== compileGeneration) return;
    const before = usePreviewStore.getState().progress;
    const since = before?.state === next.state ? before.since : Date.now();
    set({ progress: { ...next, since } });
  };
  try {
    const outcome = await compileProject(project.path, mainFile, onProgress);
    if (generation !== compileGeneration) return;
    set({ engine: outcome.engine, progress: null });
    const tables = await findTableProblems(
      outcome.overfull,
      outcome.issues,
      async (file) => texts[file] ?? (await currentText(file)),
    );
    const issues = [...outcome.issues, ...wideTableIssues(tables)];
    if (outcome.success) {
      try {
        const pdfBytes = await getPdf(project.path, mainFile);
        if (generation !== compileGeneration) return;
        set({
          status: "ok",
          pdfBytes,
          issues,
          tables,
          log: outcome.log,
          error: null,
          errorKind: null,
        });
        compiled();
      } catch (e) {
        if (generation !== compileGeneration) return;
        set({
          status: "error",
          error: errorText(e),
          errorKind: "failed",
          issues,
          tables,
          log: outcome.log,
        });
      }
    } else {
      // Compile failed: keep the last PDF, surface issues in the panel.
      if (generation !== compileGeneration) return;
      set({
        status: "error",
        error: null,
        errorKind: null,
        issues,
        tables,
        log: outcome.log,
      });
    }
  } catch (e) {
    // Infrastructure failure (e.g. latexmk missing, the server refused).
    if (generation !== compileGeneration) return;
    set({ progress: null });
    const error = compileError(e);
    if (error.kind === "cancelled") {
      // Stopped for the queued follow-up, which sets the state itself; stopped
      // by hand, back to where it was.
      if (queued === null) set({ status: before });
      return;
    }
    set({
      status: "error",
      error: error.message,
      errorKind: error.kind,
      issues: [],
      tables: [],
      log: null,
    });
  }
}

/** A compile error as `compileProject` throws it, or any other error. */
export function compileError(e: unknown): CompileError {
  if (typeof e === "object" && e !== null && "kind" in e && "message" in e) {
    return e as CompileError;
  }
  return { kind: "failed", message: errorText(e), retryAfter: null };
}
