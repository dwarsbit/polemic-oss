/**
 * The reference check while someone writes: the entries of the project's
 * .bib files, which of them were retracted, and their keys marked in the
 * code editor, where the text cites them and in the .bib file.
 */

import { fileNotification } from "@scholarkit/account-menu";
import {
  noticeLabel,
  NoticePill,
  noticesToFile,
  useNotices,
  type AskNotices,
  type AskReferences,
  type NoticesAnswer,
  type Notices,
  type ReferencesAnswer,
} from "@scholarkit/assistant";
import { t } from "@scholarkit/i18n";
import {
  createContext,
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { cn } from "cn";
import { CircleAlert, CircleX } from "lucide-react";
import { useFileTexts } from "@/hooks/useFileTexts";
import { flattenBibPaths, type BibEntry } from "@/lib/bib-entries";
import { useCitationFlags, type CitationFlag } from "@/lib/citation-marks";
import {
  checkedEntry,
  entryWorks,
  keyFlags,
  type EntryWork,
} from "@/lib/reference-check";
import { accountLookupPost } from "@/lib/tauri";
import { useAccountStore } from "@/store/account";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";

/** An answer of the server's lookups, or its refusal in its own words. */
async function ask<Answer>(
  path: "/api/lookup/notices" | "/api/lookup/references",
  question: object,
): Promise<Answer> {
  const answer = await accountLookupPost(path, question);
  if (answer.status === 200) return answer.body as Answer;
  const message = (answer.body as { message?: unknown } | null)?.message;
  throw new Error(
    answer.status === 401
      ? t("Sign in to your Scholarkit account to check your references.")
      : typeof message === "string" && message
        ? message
        : t("The check didn't reach the server. Try again."),
  );
}

const askNotices: AskNotices = (prefixes) =>
  ask<NoticesAnswer>("/api/lookup/notices", { prefixes });
export const askReferences: AskReferences = (question) =>
  ask<ReferencesAnswer>("/api/lookup/references", question);

export const referencesProject = (path: string) => `polemic:${path}`;

interface ProjectReferences {
  /** The entries of the project's .bib files, each key once. */
  works: EntryWork[];
  /** The project's .bib files. */
  bibs: string[];
  notices: Notices;
}

const References = createContext<ProjectReferences | null>(null);

export const useReferences = () => useContext(References);

const isText = (path: string | null): path is string =>
  path !== null && /\.(?:tex|ltx|bib)$/i.test(path);

export function ReferencesProvider({ children }: { children: ReactNode }) {
  const project = useProjectStore((s) => s.project?.path ?? "");
  const files = useProjectStore((s) => s.files);
  const activeFile = useProjectStore((s) => s.activeFile);
  const signedIn = useAccountStore((s) => s.status?.signedIn ?? false);
  const bibs = useMemo(() => flattenBibPaths(files), [files]);
  const texts = useFileTexts(bibs);
  const activeBib = activeFile !== null && bibs.includes(activeFile);
  const live = useDeferredValue(useEditorStore((s) => (activeBib ? s.content : null)));
  const works = useMemo(
    () =>
      entryWorks(
        bibs.map((file) => ({
          file,
          text: (file === activeFile ? live : texts[file]) ?? "",
        })),
      ),
    [bibs, activeFile, live, texts],
  );
  const notices = useNotices(
    referencesProject(project),
    works,
    signedIn ? askNotices : null,
    // Also into the account's notifications, for a project that is in the account.
    (fresh) => noticesToFile(fresh, works).forEach(fileNotification),
  );

  const tones = useMemo(() => {
    const found = new Map<string, CitationFlag["tone"]>();
    for (const work of works) {
      const notice = notices.marked(work);
      if (notice) found.set(work.id, notice.kind === "retracted" ? "bad" : "warn");
    }
    return found;
  }, [works, notices]);
  // Nothing follows the typing while there is nothing to mark.
  const shown = tones.size > 0 && isText(activeFile) ? activeFile : null;
  const text = useDeferredValue(useEditorStore((s) => (shown ? s.content : null)));
  useEffect(() => {
    useCitationFlags
      .getState()
      .setKeys(shown && text !== null ? { [shown]: keyFlags(shown, text, tones) } : {});
  }, [shown, text, tones]);

  const value = useMemo(() => ({ works, bibs, notices }), [works, bibs, notices]);
  return <References value={value}>{children}</References>;
}

/** An entry's notice in a list, in the color of its mark in the text. */
export function EntryNotice({
  entry,
  compact = false,
}: {
  entry: BibEntry;
  /** Only the sign, where a row is narrow. */
  compact?: boolean;
}) {
  const references = useReferences();
  // Not marked any more once the person says that they know.
  const notice = references?.notices.marked(checkedEntry(entry));
  if (!notice) return null;
  if (!compact) return <NoticePill notice={notice} />;
  const bad = notice.kind === "retracted";
  const Sign = bad ? CircleX : CircleAlert;
  return (
    <span
      role="img"
      className={cn("mx-1 shrink-0", bad ? "text-destructive" : "text-warning")}
      title={noticeLabel(notice)}
      aria-label={noticeLabel(notice)}
    >
      <Sign className="size-3.5" />
    </span>
  );
}

/** The dot on the check's button: the text cites a work, or the .bib has one, with a notice. */
export function ReferenceAlert() {
  const references = useReferences();
  if (!references?.works.some((work) => references.notices.marked(work))) return null;
  return (
    <span className="absolute top-1 right-1 size-1.75 rounded-full bg-destructive" />
  );
}
