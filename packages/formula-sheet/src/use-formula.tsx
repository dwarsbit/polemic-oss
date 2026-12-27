import type { Sheet } from "@scholarkit/formula";
import { t } from "@scholarkit/i18n";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import type { ServerAt } from "./lazy";
import type { PlotFiles } from "./plot-files";

// The card, the dialog and the engine are large: they load when someone opens an equation.
const parts = () => import("./lazy");
const LazyCard = lazy(() => parts().then(({ CardHere }) => ({ default: CardHere })));
const Dialog = lazy(() => parts().then(({ DialogHere }) => ({ default: DialogHere })));

/**
 * Our server for an app whose window can't ask it: `post` sends a question to a path and answers
 * with the status and the text that came back.
 */
export const serverThrough = (
  post: (path: string, question: unknown) => Promise<{ status: number; body: string }>,
): ServerAt => ({
  fetch: async (path, init) => {
    const { status, body } = await post(String(path), JSON.parse(String(init?.body)));
    return new Response(body, { status });
  },
});

/** What Formula needs from an app and its project. */
export interface FormulaHost {
  /** A plot's file. Rejects when it can't be read. */
  read: (path: string) => Promise<string | Uint8Array>;
  /** Keeps a plot: at `path`, or as a new file. Gives its path. */
  save: (path: string | null, files: PlotFiles) => Promise<string>;
  /** Asks our server; null where the app can't reach it. */
  server: ServerAt | null;
  /** The color of the first curve in a saved plot. */
  tint: string;
  /** What puts an answer into the document, such as Add below. */
  words: () => { add: string; note?: string };
  /** The first name of someone else who has the plot open in the dialog now. */
  editing?: (path: string) => string | null;
  /** Tells the others which plot is open here; null once it closes. */
  onEditing?: (path: string | null) => void;
  /** A plot couldn't be opened or kept. */
  onProblem: (message: string) => void;
}

/** An equation in a document, and where what comes out of it goes. */
export interface CardHere {
  tex: string;
  /** The formulas before it in the text, in their order. */
  above: string[];
  /** It was opened to ask something, so it also says when Formula can do nothing. */
  wanted?: boolean;
  onAdd: (latex: string) => void;
  /** A plot was kept at `path`. */
  onPlot: (path: string) => void;
  /** A sheet opens over the document. */
  onSheet?: () => void;
}

interface Open {
  /** Null for a plot that isn't in the document yet. */
  path: string | null;
  sheet: Sheet;
  onPlot: (path: string) => void;
}

/** Formula in an app's documents: the card for an equation, and the dialog while it is open. */
export function useFormula(host: FormulaHost): {
  Card: ComponentType<CardHere>;
  edit: (path: string) => void;
  dialog: ReactNode;
} {
  const [open, setOpen] = useState<Open | null>(null);
  const latest = useRef(host);
  useEffect(() => {
    latest.current = host;
  });

  // Kept from one render to the next, or the card would start over each time.
  const Card = useCallback((here: CardHere) => {
    const { server, tint, words, save, onProblem } = latest.current;
    return (
      <Suspense fallback={<p>{t("Opening Formula…")}</p>}>
        <LazyCard
          tex={here.tex}
          above={here.above}
          wanted={here.wanted}
          server={server}
          tint={tint}
          words={words()}
          onAdd={here.onAdd}
          onAddPlot={(files) =>
            void save(null, files).then(here.onPlot, (error: unknown) =>
              onProblem(error instanceof Error ? error.message : String(error)),
            )
          }
          onSheet={(sheet) => {
            here.onSheet?.();
            setOpen({ path: null, sheet, onPlot: here.onPlot });
          }}
        />
      </Suspense>
    );
  }, []);

  const edit = useCallback((path: string) => {
    const { read, onEditing, onProblem } = latest.current;
    void Promise.all([read(path), import("@scholarkit/formula")])
      .then(([file, { sheetIn }]) => {
        const sheet = sheetIn(file);
        if (!sheet) throw new Error(path);
        setOpen({ path, sheet, onPlot: () => {} });
        onEditing?.(path);
      })
      .catch(() =>
        onProblem(
          t("{name} can’t be opened. The file may be damaged or gone.", {
            name: path.slice(path.lastIndexOf("/") + 1),
          }),
        ),
      );
  }, []);

  const close = () => {
    setOpen(null);
    host.onEditing?.(null);
  };
  return {
    Card,
    edit,
    dialog: open && (
      <Suspense fallback={null}>
        <Dialog
          sheet={open.sheet}
          existing={open.path !== null}
          editing={open.path ? (host.editing?.(open.path) ?? null) : null}
          server={host.server}
          tint={host.tint}
          onSave={async (files) => open.onPlot(await host.save(open.path, files))}
          onClose={close}
        />
      </Suspense>
    ),
  };
}
