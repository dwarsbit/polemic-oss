/**
 * The citation check in Polemic: the shared panel of @scholarkit/assistant
 * in the right column. Polemic reads the citations from the LaTeX files,
 * finds each cited work in the person's binders by what the .bib entry
 * says of it, and marks what the check flags in the code editor.
 */

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { pageAddress } from "@scholarkit/account-menu/addresses";
import {
  CitationPanel,
  citedIn,
  judgeWith,
  suggestWith,
  type CheckRequest,
  type CheckResponse,
  type Cited,
  type CitationMark,
  type CitationModel,
} from "@scholarkit/assistant";
import { t } from "@scholarkit/i18n";
import { useSource } from "@/components/Assistant";
import { useDocumentOrder } from "@/hooks/useDocumentOrder";
import { aiConfigured, providerOf } from "@/lib/ai-providers";
import { flattenBibPaths } from "@/lib/bib-entries";
import { citationsInLatex, rewordingEdit, worksOf } from "@/lib/citation-check";
import { applyEditsInView } from "@/lib/editor-edits";
import { useCitationFlags, type CitationFlag } from "@/lib/citation-marks";
import { runPanelCommand } from "@/lib/panel-commands";
import { accountCitationCheck, readProjectFile } from "@/lib/tauri";
import { isWeb } from "@/lib/target";
import { useAccountStore } from "@/store/account";
import { send, useAssistantStore } from "@/store/assistant";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";
import { readAssistantSource, useSettingsStore } from "@/store/settings";

const isTex = (path: string) => /\.(?:tex|ltx)$/i.test(path);
const nameOf = (path: string) => path.split("/").pop() ?? path;

/** Opens a page of Scholarkit, named by its path, in the browser. */
function openPage(path: string) {
  if (isWeb) window.open(pageAddress(path), "_blank", "noopener");
  else {
    const server = useAccountStore.getState().status?.server;
    if (server) void openUrl(pageAddress(path, server));
  }
}

/** The server's answer to a check, or its refusal in its own words. */
async function askServer(request: CheckRequest): Promise<CheckResponse> {
  const answer = await accountCitationCheck(JSON.stringify(request));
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

/** The other files of the project a check reads: the .bib files, and the .tex files by name. */
function useProjectTexts(texFiles: string[]) {
  const project = useProjectStore((s) => s.project);
  const files = useProjectStore((s) => s.files);
  const buffers = useProjectStore((s) => s.buffers);
  const activeFile = useProjectStore((s) => s.activeFile);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const wanted = useMemo(
    () => [...new Set([...flattenBibPaths(files), ...texFiles])].sort(),
    [files, texFiles],
  );
  const key = wanted.join("\n");
  useEffect(() => {
    if (!project) return;
    let stale = false;
    const timer = setTimeout(() => {
      void (async () => {
        const read: Record<string, string> = {};
        for (const path of wanted) {
          if (path === activeFile) continue;
          read[path] =
            buffers[path] ??
            (await readProjectFile(project.path, path).catch(() => ""));
        }
        if (!stale) setTexts(read);
      })();
    }, 200);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names the files
  }, [project, key, buffers, activeFile]);
  return { texts, bibs: flattenBibPaths(files) };
}

export function CitationCheckDock() {
  const project = useProjectStore((s) => s.project);
  const activeFile = useProjectStore((s) => s.activeFile);
  const live = useDeferredValue(useEditorStore((s) => s.content));
  const order = useDocumentOrder();
  const signedIn = useAccountStore((s) => s.status?.signedIn ?? false);
  const [scope, setScope] = useState<"file" | "project">("file");
  const [selected, setSelected] = useState<string | null>(null);

  const texFiles = useMemo(
    () => (scope === "project" ? (order ?? []).filter(isTex) : []),
    [scope, order],
  );
  const { texts, bibs } = useProjectTexts(texFiles);
  const textOf = useCallback(
    (path: string) => (path === activeFile ? live : (texts[path] ?? "")),
    [activeFile, live, texts],
  );
  const works = useMemo(() => worksOf(bibs.map(textOf)), [bibs, textOf]);
  const inFile = activeFile !== null && isTex(activeFile) ? activeFile : null;
  const cited = useMemo(() => {
    const read =
      scope === "project" && texFiles.length ? texFiles : inFile ? [inFile] : [];
    return read.flatMap((file) =>
      citedIn(file, citationsInLatex(textOf(file)), (key) => works.get(key) ?? null),
    );
  }, [scope, texFiles, inFile, textOf, works]);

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
      judge: judgeWith(send),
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
        from: mark.cited.found.from,
        to: mark.cited.found.to,
        tone: mark.tone,
        selected: mark.selected,
      });
    useCitationFlags.getState().setFlags(flags);
  }, []);

  if (!project) return null;
  return (
    <CitationPanel
      key={project.path}
      project={`polemic:${project.path}`}
      cited={cited}
      where={
        scope === "project"
          ? t("in this project")
          : inFile
            ? t("in {file}", { file: nameOf(inFile) })
            : ""
      }
      draft="text"
      scope={{
        options: [
          { id: "file", label: t("This file") },
          { id: "project", label: t("Whole project") },
        ],
        value: scope,
        onChange: (id) => {
          setSelected(null);
          setScope(id === "project" ? "project" : "file");
        },
      }}
      check={signedIn ? askServer : null}
      model={model}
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
      onClose={() => runPanelCommand("toggle-right")}
    />
  );
}
