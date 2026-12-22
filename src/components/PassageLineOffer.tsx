import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { EntryDraft } from "@/lib/bib-entries";
import { planPassageLine, printedExample } from "@/lib/passages";
import { editProjectFile, projectTexFiles } from "@/lib/project-bib";
import { t } from "@scholarkit/i18n";

/**
 * After adding a work cited by its short title: biblatex puts a comma after it, “Rep., 514a”.
 * Offers the line for the preamble that leaves the comma out, once: a project that has the
 * line, or its own, gets no offer.
 */
export function PassageLineOffer({ entry }: { entry: Pick<EntryDraft, "fields"> }) {
  const example = printedExample(entry);
  const [file, setFile] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const wanted = example !== null;

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void projectTexFiles().then((files) => {
      if (live) setFile(planPassageLine(files)?.file ?? null);
    });
    return () => {
      live = false;
    };
  }, [wanted]);

  if (example === null || file === null) return null;
  const { short, passage } = example;

  async function add() {
    // Planned again: the file may have changed since the offer.
    const plan = planPassageLine(await projectTexFiles());
    if (plan) await editProjectFile(plan.file, plan.edit);
    setAdded(true);
  }

  return (
    <div className="flex items-center gap-3 rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground">
      <p className="min-w-0 flex-1">
        {added
          ? t("Added a line to {file}. Passages print as “{printed}”.", {
              file,
              printed: `${short} ${passage}`,
            })
          : t(
              "Passages in this work print as “{now}”. A line in {file} leaves out the comma: “{then}”.",
              { now: `${short}, ${passage}`, then: `${short} ${passage}`, file },
            )}
      </p>
      {!added && (
        <Button variant="outline" size="sm" className="h-6" onClick={() => void add()}>
          {t("Add the line")}
        </Button>
      )}
    </div>
  );
}
