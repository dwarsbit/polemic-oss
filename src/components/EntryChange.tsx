import type { Proposal } from "@scholarkit/assistant";
import { t } from "@scholarkit/i18n";
import { useMemo } from "react";
import { lineDiff } from "@/lib/diff";
import { entryChange, type EntryWork } from "@/lib/reference-check";

/** What a published version changes in its .bib entry, line by line. */
export function EntryChange({
  work,
  proposal,
}: {
  work: EntryWork;
  proposal: Proposal;
}) {
  const lines = useMemo(() => {
    const change = entryChange(work, proposal);
    return change
      ? lineDiff(change.before, change.after).filter(({ type }) => type !== "context")
      : [];
  }, [work, proposal]);
  return (
    <>
      <p className="mb-1 text-xs text-muted-foreground">
        {t("What changes in {key}", { key: work.id })}
      </p>
      <div className="overflow-hidden rounded-md border py-1 font-mono text-xs/5">
        {lines.map(({ type, text }, at) => (
          <div
            key={at}
            className={`flex gap-2 px-2 ${type === "add" ? "bg-success/10" : "bg-destructive/10"}`}
          >
            <span
              className={type === "add" ? "text-success" : "text-destructive"}
              aria-label={type === "add" ? t("Added") : t("Removed")}
            >
              {type === "add" ? "+" : "-"}
            </span>
            <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">{text}</span>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {t("The key stays the same, so your citations keep working.")}
      </p>
    </>
  );
}
