import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { CitationPreview } from "@/components/CitationPreview";
import { PassageLineOffer } from "@/components/PassageLineOffer";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatEntry, type EntryDraft } from "@/lib/bib-entries";
import { lookUpEntry, needsSignIn, parseLookupId } from "@/lib/bib-lookup";
import type { CiteStyle } from "@/lib/citation-preview";
import { withPassages } from "@/lib/passages";
import {
  appendBibEntryToProject,
  projectBibKeys,
  projectTexFiles,
} from "@/lib/project-bib";
import { accountSignIn } from "@/lib/tauri";
import { isWeb } from "@/lib/target";
import { useAccountStore } from "@/store/account";
import { t } from "@scholarkit/i18n";

/**
 * "Import by ID": paste a DOI, an arXiv ID, a PubMed ID or an ISBN, let
 * our server look the work up (never the source itself), review the
 * entry (with a citation preview), and add it to the project's
 * bibliography. Looking up needs the Scholarkit account: signed out on
 * the desktop, the dialog offers to sign in.
 */
export function ImportByIdDialog({
  open,
  onOpenChange,
  defaultStyle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultStyle: CiteStyle;
}) {
  const account = useAccountStore((s) => s.status);
  const refreshAccount = useAccountStore((s) => s.refresh);
  const signedIn = isWeb || account?.signedIn === true;
  const [signingIn, setSigningIn] = useState(false);

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  /** The entry added last: one cited by its short title may need a line in the preamble. */
  const [latest, setLatest] = useState<EntryDraft | null>(null);

  const parsed = useMemo(() => parseLookupId(input), [input]);
  const trimmed = input.trim();

  useEffect(() => {
    if (open && !isWeb && account === null) void refreshAccount();
  }, [open, account, refreshAccount]);

  async function signIn() {
    setSigningIn(true);
    setError(null);
    try {
      await accountSignIn();
      await refreshAccount();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setSigningIn(false);
    }
  }

  async function fetchEntry() {
    if (parsed === null || busy) return;
    setBusy(true);
    setError(null);
    setDraft(null);
    setMessage(null);
    try {
      const found = await lookUpEntry(parsed, await projectBibKeys());
      const texTexts = (await projectTexFiles()).map(({ content }) => content);
      setDraft(withPassages(found, texTexts));
    } catch (e) {
      // The desktop app's sign-in was forgotten: show the sign-in again.
      if (needsSignIn(e)) void refreshAccount();
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    if (draft === null) return;
    const result = await appendBibEntryToProject(
      formatEntry(draft.type, draft.key, draft.fields),
      draft.key,
    );
    if (result === null) return;
    setMessage(
      t("Added {key} to {target}.", { key: draft.key, target: result.target }),
    );
    setLatest(draft);
    setDraft(null);
    setInput("");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Import by ID")}</DialogTitle>
          <DialogDescription className="text-xs">
            {t(
              "Paste a DOI, an arXiv ID, a PubMed ID (PMID:…) or an ISBN, or a doi.org, arxiv.org or PubMed link.",
            )}
          </DialogDescription>
        </DialogHeader>
        {!signedIn ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              {t(
                "Sign in to your Scholarkit account to look up IDs. We look the ID up for you: only the ID you paste is sent.",
              )}
            </p>
            <Button size="sm" disabled={signingIn} onClick={() => void signIn()}>
              {signingIn && <Loader2 className="size-3 animate-spin" />}
              {signingIn ? t("Waiting for the browser…") : t("Sign in")}
            </Button>
            {error !== null && <p className="text-xs text-destructive">{error}</p>}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input
                autoFocus
                className="h-7 min-w-0 flex-1 rounded-md font-mono text-xs"
                placeholder={t("10.1038/nature14539 or PMID:31452104")}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setError(null);
                  setDraft(null);
                  setMessage(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void fetchEntry();
                }}
              />
              <Button
                size="sm"
                className="h-7"
                disabled={parsed === null || busy}
                onClick={() => void fetchEntry()}
              >
                {busy && <Loader2 className="size-3 animate-spin" />}
                {t("Fetch")}
              </Button>
            </div>
            {trimmed.length > 0 && parsed === null && (
              <p className="text-xs text-muted-foreground">
                {t("That isn't a DOI, an arXiv ID, a PubMed ID or an ISBN.")}
              </p>
            )}
            {error !== null && <p className="text-xs text-destructive">{error}</p>}
            {draft !== null && (
              <div className="space-y-2">
                <div className="rounded-md border p-2 text-xs">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono">{draft.key}</span>
                    <span className="text-2xs text-muted-foreground">{draft.type}</span>
                  </div>
                  <p className="mt-0.5 text-muted-foreground">
                    {draft.fields.find((f) => f.name === "title")?.value ??
                      "(untitled)"}
                  </p>
                </div>
                <CitationPreview
                  entry={{ type: draft.type, key: draft.key, fields: draft.fields }}
                  defaultStyle={defaultStyle}
                />
              </div>
            )}
            {message !== null && (
              <p className="text-xs text-muted-foreground">{message}</p>
            )}
            {message !== null && latest !== null && (
              <PassageLineOffer key={latest.key} entry={latest} />
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            {draft === null ? t("Done") : t("Cancel")}
          </Button>
          {draft !== null && (
            <Button size="sm" onClick={() => void add()}>
              {t("Add to project")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function messageOf(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return t("The lookup failed.");
}
