/**
 * The citation check in Polemic: the shared panel of @scholarkit/assistant
 * in the right column. Polemic reads the citations from the LaTeX files,
 * finds each cited work in the person's binders by what the .bib entry
 * says of it, and marks what the check flags in the code editor. Its
 * second tab checks the entries of the .bib files themselves.
 */

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  CitationPanel,
  citedIn,
  suggestWith,
  type CheckRequest,
  type CheckResponse,
  type Cited,
  type CitationMark,
  type CitationModel,
  referenceRows,
  useVersions,
  type CheckedWork,
  type FoundCitation,
  type ReferenceTabProps,
} from "@scholarkit/assistant";
import {
  NumberTab,
  numbersIn,
  useNumbers,
  type NumberMark,
} from "@scholarkit/chart-editor/number-check";
import { isShown } from "@scholarkit/features";
import { t } from "@scholarkit/i18n";
import { useSource } from "@/components/Assistant";
import { EntryChange } from "@/components/EntryChange";
import {
  askReferences,
  referencesProject,
  useReferences,
} from "@/components/References";
import { useDocumentOrder } from "@/hooks/useDocumentOrder";
import { useFileTexts } from "@/hooks/useFileTexts";
import { aiConfigured, providerOf } from "@/lib/ai-providers";
import { flattenBibPaths } from "@/lib/bib-entries";
import { citationsInLatex, rewordingEdit, worksOf } from "@/lib/citation-check";
import { applyEditsInView } from "@/lib/editor-edits";
import { useCitationFlags, type CitationFlag } from "@/lib/citation-marks";
import { runPanelCommand } from "@/lib/panel-commands";
import { texPaths } from "@/lib/project-texts";
import { putFound } from "@/lib/put-found";
import { openPage } from "@/lib/work";
import type { EntryWork } from "@/lib/reference-check";
import { accountLookupPost } from "@/lib/tauri";

import { useAccountStore } from "@/store/account";
import { send, useAssistantStore } from "@/store/assistant";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";
import { useWorkStore } from "@/store/work";
import { readAssistantSource, useSettingsStore } from "@/store/settings";

const isTex = (path: string) => /\.(?:tex|ltx)$/i.test(path);
const nameOf = (path: string) => path.split("/").pop() ?? path;

// Only the file someone types in changes, so the others aren't read again at every key.
const read = new Map<string, { source: string; found: FoundCitation[] }>();

function citationsOf(file: string, source: string): FoundCitation[] {
  const last = read.get(file);
  if (last?.source === source) return last.found;
  const found = citationsInLatex(source);
  read.set(file, { source, found });
  return found;
}

/** Whether the numbers of tests are checked too. */
const hasNumbers = __CHART_TESTS__ && isShown("chart-tests");

const readNumbers =
  __CHART_TESTS__ && hasNumbers
    ? (file: string, source: string) => numbersIn(file, source, "latex")
    : () => [];

const rangeOf = ({ found: { from, to } }: Cited) => ({ from, to });

/** Where a citation has the key of its work: one command can cite several. */
function keyIn(cited: Cited) {
  const { raw, from } = cited.found;
  const open = raw.lastIndexOf("{");
  const at = raw.indexOf(cited.key, open + 1);
  return open === -1 || at === -1
    ? rangeOf(cited)
    : { from: from + at, to: from + at + cited.key.length };
}

/** The server's answer to a check, or its refusal in its own words. */
async function askServer(request: CheckRequest): Promise<CheckResponse> {
  const answer = await accountLookupPost(
    "/api/lookup/binders/citations/check",
    request,
  );
  if (answer.status === 200) return answer.body as CheckResponse;
  const message = (answer.body as { message?: unknown } | null)?.message;
  throw new Error(
    answer.status === 401
      ? t("Sign in to your Scholarkit account to check citations.")
      : typeof message === "string" && message
        ? message
        : t("The check didn't reach the server. Try again."),
  );
}

const NO_WORKS: EntryWork[] = [];
/** Before the project's place is known. */
const NOWHERE = { device: "here" };

/** The References tab: the entries of the project's .bib files. */
function useReferenceTab(cited: Cited[]): ReferenceTabProps | null {
  const project = useProjectStore((s) => s.project);
  const signedIn = useAccountStore((s) => s.status?.signedIn ?? false);
  const references = useReferences();
  const works = references?.works ?? NO_WORKS;
  const versions = useVersions(
    referencesProject(project?.path ?? ""),
    works,
    signedIn ? askReferences : null,
  );
  const rows = useMemo(
    () => (references ? referenceRows(works, references.notices, versions) : []),
    [works, references, versions],
  );
  const citations = useCallback(
    (work: CheckedWork) => cited.filter((entry) => entry.key === work.id),
    [cited],
  );
  if (!references) return null;
  const { bibs, notices } = references;
  return {
    rows,
    where:
      bibs.length === 1
        ? t("in {file}", { file: nameOf(bibs[0]) })
        : t("in this project"),
    notices,
    versions,
    signedIn,
    citations,
    onUse: project?.readOnly ? undefined : putFound,
    onShow: (work) => {
      const { file, entry } = work as EntryWork;
      void (async () => {
        const store = useProjectStore.getState();
        if (file !== store.activeFile) await store.openFile(file);
        useEditorStore.getState().jumpTo(entry.line);
      })();
    },
    changes: (work, proposal) => (
      <EntryChange work={work as EntryWork} proposal={proposal} />
    ),
    onOpen: (url) => void openUrl(url),
  };
}

export function CitationCheckDock() {
  const project = useProjectStore((s) => s.project);
  const files = useProjectStore((s) => s.files);
  const activeFile = useProjectStore((s) => s.activeFile);
  const live = useDeferredValue(useEditorStore((s) => s.content));
  const order = useDocumentOrder();
  const signedIn = useAccountStore((s) => s.status?.signedIn ?? false);
  const scope = useWorkStore((s) => s.checkScope);
  const setScope = useWorkStore((s) => s.setCheckScope);
  const place = useWorkStore((s) => s.place) ?? NOWHERE;
  const [selected, setSelected] = useState<string | null>(null);

  const texFiles = useMemo(
    () => (order ? order.filter(isTex) : texPaths(files)),
    [order, files],
  );
  const bibs = useMemo(() => flattenBibPaths(files), [files]);
  const texts = useFileTexts(useMemo(() => [...bibs, ...texFiles], [bibs, texFiles]));
  const textOf = useCallback(
    (path: string) => (path === activeFile ? live : (texts[path] ?? "")),
    [activeFile, live, texts],
  );
  const works = useMemo(() => worksOf(bibs.map(textOf)), [bibs, textOf]);
  const inFile = activeFile !== null && isTex(activeFile) ? activeFile : null;
  // Every citation of the project: a reference is counted in all of its files.
  const all = useMemo(
    () =>
      [...new Set([...texFiles, ...(inFile ? [inFile] : [])])].flatMap((file) =>
        citedIn(file, citationsOf(file, textOf(file)), (key) => works.get(key) ?? null),
      ),
    [texFiles, inFile, textOf, works],
  );
  const tested = useMemo(
    () =>
      (scope === "project" && texFiles.length
        ? texFiles
        : inFile
          ? [inFile]
          : []
      ).flatMap((file) => readNumbers(file, textOf(file))),
    [scope, texFiles, inFile, textOf],
  );
  const numbers = useNumbers(`polemic:${project?.path ?? ""}`, tested);
  const cited = useMemo(
    () =>
      scope === "project" && texFiles.length
        ? all
        : all.filter((entry) => entry.file === inFile),
    [scope, texFiles, inFile, all],
  );

  // Paraphrases get their verdict from the assistant's model, where one is set up.
  const source = useSource();
  const assistantSource = useSettingsStore((s) => s.assistantSource);
  const ai = useSettingsStore((s) => s.ai);
  const ours = readAssistantSource(assistantSource, ai) === "scholarkit";
  useEffect(() => {
    if (ours && useAssistantStore.getState().usage === null)
      void useAssistantStore.getState().refreshUsage();
  }, [ours]);
  const model = useMemo<CitationModel>(() => {
    if (source.plus) return { state: "plus", onPlans: () => openPage("/account#plan") };
    const onSettings = () => useSettingsStore.getState().openSettings("assistant");
    if (!ours && !aiConfigured(ai)) return { state: "setup", onSettings };
    if (ours && !signedIn) return { state: "setup", onSettings };
    if (source.blocked) return { state: "blocked", why: source.blocked };
    const provider = providerOf(ai);
    return {
      state: "ready",
      ours,
      provider: ours ? "Scholarkit AI" : (provider?.name ?? ""),
      local: !ours && provider !== null && !provider.needsKey,
      own: ours ? null : send,
      suggest: suggestWith(send),
    };
  }, [source.plus, source.blocked, ours, ai, signedIn]);

  const select = useCallback((entry: Cited | null) => {
    setSelected(entry?.id ?? null);
    if (!entry) return;
    void (async () => {
      const store = useProjectStore.getState();
      if (entry.file !== store.activeFile) await store.openFile(entry.file);
      useEditorStore.getState().jumpTo(entry.found.line);
    })();
  }, []);
  const setMarks = useCallback((marks: CitationMark[]) => {
    const flags: Record<string, CitationFlag[]> = {};
    for (const mark of marks)
      (flags[mark.cited.file] ??= []).push({
        ...(mark.alone ? keyIn(mark.cited) : rangeOf(mark.cited)),
        tone: mark.tone,
        selected: mark.selected,
      });
    useCitationFlags.getState().setFlags(flags);
  }, []);

  const setNumberMarks = useCallback((marks: NumberMark[]) => {
    const flags: Record<string, CitationFlag[]> = {};
    for (const { found, tone, selected } of marks)
      (flags[found.file] ??= []).push({
        from: found.from,
        to: found.to,
        tone,
        selected,
      });
    useCitationFlags.getState().setFlags(flags);
  }, []);

  const references = useReferenceTab(all);

  if (!project || !references) return null;
  const where =
    scope === "project"
      ? t("in this project")
      : inFile
        ? t("in {file}", { file: nameOf(inFile) })
        : "";
  const scopes = {
    options: [
      { id: "file", label: t("This file") },
      { id: "project", label: t("Whole project") },
    ],
    value: scope,
    onChange: (id: string) => {
      setSelected(null);
      setScope(id === "project" ? "project" : "file");
    },
  };
  return (
    <CitationPanel
      key={project.path}
      project={`polemic:${project.path}`}
      cited={cited}
      where={where}
      draft="text"
      scope={scopes}
      numbers={
        __CHART_TESTS__ && hasNumbers
          ? {
              count: numbers.count,
              wrong: numbers.wrong.length,
              tab: (
                <NumberTab
                  numbers={numbers}
                  where={where}
                  scope={scopes}
                  place={({ file, line }) =>
                    scope === "project"
                      ? t("Go to {file}, line {line}", { file: nameOf(file), line })
                      : t("Go to line {line}", { line })
                  }
                  onShow={({ file, line }) =>
                    void (async () => {
                      const store = useProjectStore.getState();
                      if (file !== store.activeFile) await store.openFile(file);
                      useEditorStore.getState().jumpTo(line);
                    })()
                  }
                  onMarks={setNumberMarks}
                />
              ),
            }
          : undefined
      }
      check={signedIn ? askServer : null}
      model={model}
      background={
        scope === "file" && inFile
          ? { app: "polemic", place: { ...place, path: inFile }, name: nameOf(inFile) }
          : { app: "polemic", place, name: project.name }
      }
      meaning={model.state === "ready" && model.ours}
      usage={source.usage}
      onUsed={() => void useAssistantStore.getState().refreshUsage()}
      selected={selected}
      onSelect={select}
      onMarks={setMarks}
      onReword={async (rewording) => {
        const { file, found } = rewording.cited;
        if (file !== useProjectStore.getState().activeFile)
          throw new Error(t("Open the file to keep a wording."));
        const edit = rewordingEdit(
          useEditorStore.getState().content,
          found.from,
          rewording.from,
          rewording.to,
        );
        if (!edit || !applyEditsInView([edit], "input.reword", { isolate: true }))
          throw new Error(
            t("The LaTeX doesn't have these words in one piece. Change them yourself."),
          );
      }}
      onOpenSource={(found, passage) => {
        if (!found.binder || !found.path) return;
        const query = new URLSearchParams({ item: found.path });
        if (passage?.page)
          query.set(
            found.unit === "chapter" ? "chapter" : "page",
            String(passage.page),
          );
        if (passage?.text) {
          // The start of the passage, whole words: enough for Binder to find it by.
          const words = passage.text.replace(/\s+/g, " ").trim();
          const cut = words.length > 400 ? words.lastIndexOf(" ", 400) : -1;
          query.set("text", cut > 0 ? words.slice(0, cut) : words.slice(0, 400));
        }
        query.set("from", "polemic");
        openPage(
          `/binder/projects/${encodeURIComponent(found.binder)}?${query.toString()}`,
        );
      }}
      references={references}
      onClose={() => runPanelCommand("toggle-right")}
    />
  );
}
