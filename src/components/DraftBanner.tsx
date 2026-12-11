import { useEffect, useState } from "react";
import { Sparkles, Undo2 } from "lucide-react";
import { t } from "@scholarkit/i18n";
import { Button } from "@/components/ui/button";
import { draftOf } from "@/lib/drafts/draft";
import { expandPaper, numbersNotIn } from "@/lib/drafts/paper";
import { keepTheDraft, undoDraft } from "@/lib/drafts/run";
import { texPathsOf } from "@/lib/doc-structure";
import { errorText } from "@/lib/error-text";
import { currentText } from "@/lib/project-texts";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";

/**
 * Over the editor while the open file is a draft (its first line is
 * `% draft: <paper>`): where it came from, numbers the paper doesn't
 * have, and Undo or Keep.
 */
export function DraftBanner() {
  const path = useProjectStore((s) => s.activeFile);
  const content = useEditorStore((s) => s.content);
  const paperPath = path === null ? null : draftOf(content);
  const [missing, setMissing] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (paperPath === null) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void expandPaper(
        paperPath,
        currentText,
        texPathsOf(useProjectStore.getState().files),
      )
        .then((paper) => {
          if (!cancelled) setMissing(numbersNotIn(content, paper));
        })
        .catch(() => {
          if (!cancelled) setMissing([]);
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [paperPath, content]);

  if (path === null || paperPath === null) return null;
  const file = path.split("/").pop() ?? path;
  const paper = paperPath.split("/").pop() ?? paperPath;
  const poster = /\{tikzposter\}/.test(content.slice(0, 600));

  const act = async (action: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await action();
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="status"
      className="absolute inset-x-3 bottom-3 z-20 flex items-start gap-3 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg"
    >
      <Sparkles className="mt-0.5 size-4 flex-none text-tint-foreground" aria-hidden />
      <div className="min-w-0 flex-1 text-[13px] leading-relaxed">
        <p>
          <span className="font-medium">
            {t("Drafted {file} from {paper}.", { file, paper })}
          </span>{" "}
          {poster
            ? t(
                "Figures, tables and citations come from your paper. Check each number before you print.",
              )
            : t(
                "Figures, tables and citations come from your paper. Check each number before you present.",
              )}
        </p>
        {missing.length > 0 && (
          <p className="mt-1 text-xs text-destructive">
            {t("The paper doesn’t have these numbers: {numbers}.", {
              numbers: missing.join(", "),
            })}
          </p>
        )}
        {problem && <p className="mt-1 text-xs text-destructive">{problem}</p>}
        <div className="mt-2 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void act(() => undoDraft(path, paperPath))}
          >
            <Undo2 />
            {t("Undo")}
          </Button>
          <Button
            size="sm"
            disabled={busy}
            title={t(
              "Keeps the draft and takes out the lines that say where it came from",
            )}
            onClick={() => void act(() => keepTheDraft(path, content))}
          >
            {t("Keep")}
          </Button>
        </div>
      </div>
    </div>
  );
}
