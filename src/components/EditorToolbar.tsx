import { useMemo, useState } from "react";
import { hasChart } from "@/lib/chart";
import { hasMolecule } from "@/lib/molecule";
import { newChart, newDiagram, newMolecule } from "@/store/diagrams";
import { useDialogsStore } from "@/store/dialogs";
import { insertOrEditTable } from "@/lib/editor-table";
import {
  Bold,
  Image,
  Italic,
  List,
  ListOrdered,
  TableProperties,
  Underline,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Separator } from "@/components/ui/separator";
import { InsertMenu } from "@/components/InsertMenu";
import { NewTheoremDialog } from "@/components/NewTheoremDialog";
import { SuggestToggle } from "@/components/SuggestToggle";
import { wrapFigure } from "@/lib/editor-figure";
import { insertWithCompletion } from "@/lib/editor-commands";
import { FIGURE_SCAFFOLD, TABLE_SCAFFOLD, insertAtCursor } from "@/lib/editor-insert";
import { applyEditsInView } from "@/lib/editor-edits";
import { findDocumentBegin } from "@/lib/document-markers";
import { ensurePackages } from "@/lib/editor-figure";
import { ensureInMainFile } from "@/lib/main-preamble";
import { applyTextWrapper } from "@/lib/editor-wrappers";
import {
  THEOREM_ENVS,
  missingTheoremName,
  newtheoremDeclarations,
} from "@/lib/visual/parse";
import { useEditorStore } from "@/store/editor";
import { formatShortcut } from "@/lib/platform";
import { t } from "@scholarkit/i18n";

/** A list skeleton with the caret right after the first \item. */
function listSkeleton(kind: "itemize" | "enumerate") {
  const text = `\\begin{${kind}}\n  \\item \n\\end{${kind}}`;
  return { text, cursorOffset: text.length - `\\end{${kind}}`.length - 1 };
}

/** An environment skeleton with the caret on the body line. */
function envSkeleton(env: string) {
  const text = `\\begin{${env}}\n  \n\\end{${env}}`;
  return { text, cursorOffset: text.indexOf("\n") + 3 };
}

function insertEnv(env: string) {
  const skeleton = envSkeleton(env);
  insertAtCursor(skeleton.text, skeleton.cursorOffset);
}

/** Declare a theorem environment on its own line before
 *  `\begin{document}`, with amsthm loaded. False when nothing changed. */
function declareTheorem(env: string, name: string): boolean {
  ensurePackages(["amsthm"]);
  // The package line may have shifted positions; re-read the doc.
  const { content } = useEditorStore.getState();
  const lineStart = content.lastIndexOf("\n", findDocumentBegin(content)) + 1;
  return applyEditsInView([
    { from: lineStart, to: lineStart, insert: `\\newtheorem{${env}}{${name}}\n` },
  ]);
}

/**
 * The strip below the tabs bar: the Insert menu on the left, insert
 * actions and text formatting on the right. All buttons act on the
 * editor cursor or selection and hand focus back to it.
 */
export function EditorToolbar() {
  const itemize = listSkeleton("itemize");
  const enumerate = listSkeleton("enumerate");
  const content = useEditorStore((s) => s.content);
  // \newtheorem-declared envs join the theorem section, live.
  const declared = useMemo(() => {
    const cut = findDocumentBegin(content);
    return cut === -1 ? [] : newtheoremDeclarations(content.slice(0, cut));
  }, [content]);

  const [theoremOpen, setTheoremOpen] = useState(false);

  function commitNewtheorem(
    env: string,
    display: string,
    insertInstance: boolean,
  ): string | null {
    const name =
      display.length > 0 ? display : env.charAt(0).toUpperCase() + env.slice(1);
    const contentNow = useEditorStore.getState().content;
    const beginAt = findDocumentBegin(contentNow);
    if (beginAt === -1) {
      return t("The file has no preamble: no \\begin{document} to declare before.");
    }
    const changed = declareTheorem(env, name);
    if (!changed)
      return t("The declaration needs the Code face with an open .tex file.");
    if (insertInstance) {
      insertEnv(env);
    }
    return null;
  }

  const theoremEntries = [
    ...[...THEOREM_ENVS].map((env) => ({
      env,
      label: env.charAt(0).toUpperCase() + env.slice(1),
    })),
    ...declared
      .filter((d) => !THEOREM_ENVS.has(d.env))
      .map((d) => ({ env: d.env, label: d.name.length > 0 ? d.name : d.env })),
  ];

  return (
    <div className="flex h-9 shrink-0 items-center gap-2 overflow-x-auto border-b px-2 [scrollbar-width:none] *:shrink-0">
      <InsertMenu
        theorems={theoremEntries}
        onEnv={insertEnv}
        onTheorem={(env) => {
          const { content } = useEditorStore.getState();
          const begin = findDocumentBegin(content);
          // A chapter has no preamble: its main file declares things.
          if (begin === -1) {
            void ensureInMainFile({ packages: ["amsthm"], theorem: env });
          } else {
            const name = missingTheoremName(content.slice(0, begin), env);
            if (name === null) ensurePackages(["amsthm"]);
            else declareTheorem(env, name);
          }
          insertEnv(env);
        }}
        onNewTheorem={() => setTheoremOpen(true)}
        onFigure={() =>
          insertAtCursor(FIGURE_SCAFFOLD, FIGURE_SCAFFOLD.indexOf("{}") + 1)
        }
        onDiagram={newDiagram}
        onChart={hasChart ? () => newChart() : undefined}
        onMolecule={hasMolecule ? newMolecule : undefined}
        onTable={() => insertAtCursor(TABLE_SCAFFOLD, TABLE_SCAFFOLD.indexOf("a & b"))}
        onCsv={() => useDialogsStore.getState().setCsvImport({ path: null })}
        onMath={() => insertAtCursor("\\[\n  \n\\]", "\\[\n  ".length)}
        onCitation={() => insertWithCompletion("\\cite{}", 6)}
        onFootnote={() => insertAtCursor("\\footnote{}", 11)}
      />
      <NewTheoremDialog
        open={theoremOpen}
        onOpenChange={setTheoremOpen}
        existingEnvs={[...THEOREM_ENVS, ...declared.map((d) => d.env)]}
        onCommit={commitNewtheorem}
      />
      <Separator orientation="vertical" className="h-5 data-vertical:self-center" />
      <ButtonGroup>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t("Insert or edit table ({formatShortcut})", {
            formatShortcut: formatShortcut("Mod+Shift+T"),
          })}
          onClick={() => insertOrEditTable()}
        >
          <TableProperties className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t("Figure from image ({formatShortcut})", {
            formatShortcut: formatShortcut("Mod+Alt+G"),
          })}
          onClick={() => wrapFigure()}
        >
          <Image className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t("Bulleted list")}
          onClick={() => insertAtCursor(itemize.text, itemize.cursorOffset)}
        >
          <List className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t("Numbered list")}
          onClick={() => insertAtCursor(enumerate.text, enumerate.cursorOffset)}
        >
          <ListOrdered className="size-4" />
        </Button>
      </ButtonGroup>
      <Separator orientation="vertical" className="h-5 data-vertical:self-center" />
      <ButtonGroup>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t("Bold ({formatShortcut})", {
            formatShortcut: formatShortcut("Mod+B"),
          })}
          onClick={() => applyTextWrapper("bold")}
        >
          <Bold className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t("Emphasis ({formatShortcut})", {
            formatShortcut: formatShortcut("Mod+I"),
          })}
          onClick={() => applyTextWrapper("emph")}
        >
          <Italic className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t("Underline ({formatShortcut})", {
            formatShortcut: formatShortcut("Mod+U"),
          })}
          onClick={() => applyTextWrapper("underline")}
        >
          <Underline className="size-4" />
        </Button>
      </ButtonGroup>
      <Separator orientation="vertical" className="h-5 data-vertical:self-center" />
      <SuggestToggle />
    </div>
  );
}
