import { useEffect, useState } from "react";
import { FileCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  applyDocumentSettings,
  readDocumentSettings,
  type DocumentSettings,
} from "@/lib/document-settings";
import * as api from "@/lib/tauri";
import { useDialogsStore } from "@/store/dialogs";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";
import { suggestionAuthor, useSettingsStore } from "@/store/settings";
import { useSuggestStore } from "@/store/suggest";
import { t, tn } from "@scholarkit/i18n";
import { rich } from "@scholarkit/i18n/react";

const CLASS_PRESETS = ["article", "report", "book", "scrartcl", "scrreprt", "beamer"];

const CUSTOM = "__custom__";

type EngineChoice = api.TexEngine | "auto";

const ENGINES: { value: EngineChoice; label: string }[] = [
  { value: "auto", label: t("Automatic") },
  { value: "pdflatex", label: "pdfLaTeX" },
  { value: "xelatex", label: t("XeLaTeX") },
  { value: "lualatex", label: t("LuaLaTeX") },
];

type Draft = Omit<DocumentSettings, "packageCount"> & { packageCount: number };

/**
 * Document settings: class, font size, paper, columns, draft mode, and
 * the title metadata of the MAIN file — reachable from the left rail
 * regardless of which file is open. The package count links to the
 * package manager; saving applies the preamble rewrite to the main
 * file through the shared editor store (so open editors resync).
 */
export function DocumentSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mainFile = useProjectStore((s) => s.mainFile);
  const activeFile = useProjectStore((s) => s.activeFile);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [available, setAvailable] = useState(false);
  /** Why a changed title, author or date can't be a suggestion. */
  const [titleProblem, setTitleProblem] = useState<string | null>(null);
  // The compile engine is a project setting (.polemic/project.json),
  // saved alongside but independent of the main file's preamble.
  const [engine, setEngine] = useState<EngineChoice>("auto");
  const [savedEngine, setSavedEngine] = useState<EngineChoice>("auto");
  const projectPath = useProjectStore((s) => s.project?.path ?? null);

  useEffect(() => {
    if (!open || projectPath === null) return;
    let cancelled = false;
    api
      .getProjectConfig(projectPath)
      .then((config) => {
        if (cancelled) return;
        const value = config.engine ?? "auto";
        setEngine(value);
        setSavedEngine(value);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, projectPath]);

  // Load the main file's settings whenever the dialog opens.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      const { project, buffers } = useProjectStore.getState();
      if (project === null || mainFile === null) {
        if (!cancelled) {
          setDraft(null);
          setAvailable(false);
        }
        return;
      }
      let content: string;
      if (activeFile === mainFile) {
        content = useEditorStore.getState().content; // live buffer, unsaved included
      } else if (buffers[mainFile] !== undefined) {
        content = buffers[mainFile]!;
      } else {
        try {
          content = await api.readProjectFile(project.path, mainFile);
        } catch {
          if (!cancelled) {
            setDraft(null);
            setAvailable(false);
          }
          return;
        }
      }
      if (cancelled) return;
      const settings = readDocumentSettings(content);
      setAvailable(settings !== null);
      setDraft(settings);
      setTitleProblem(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, mainFile, activeFile]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((prev) => (prev === null ? prev : { ...prev, [key]: value }));
  };

  async function save() {
    const { project, buffers, activeFile: activeNow } = useProjectStore.getState();
    if (project === null) return;
    if (engine !== savedEngine) {
      try {
        // Merge: the config holds more than the engine (ignored words).
        const config = await api.getProjectConfig(project.path);
        await api.saveProjectConfig(project.path, { ...config, engine });
        setSavedEngine(engine);
      } catch {
        return;
      }
    }
    if (draft === null || mainFile === null) {
      onOpenChange(false);
      return;
    }
    let content: string;
    if (activeNow === mainFile) {
      content = useEditorStore.getState().content;
    } else if (buffers[mainFile] !== undefined) {
      content = buffers[mainFile]!;
    } else {
      try {
        content = await api.readProjectFile(project.path, mainFile);
      } catch {
        return;
      }
    }
    let refused = false;
    const author = useSuggestStore.getState().enabled
      ? suggestionAuthor(useSettingsStore.getState())
      : null;
    const next = applyDocumentSettings(
      content,
      draft,
      author && {
        author,
        refused: (message) => {
          refused = true;
          setTitleProblem(message);
        },
      },
    );
    if (refused) return;
    if (next === null || next === content) {
      onOpenChange(false);
      return;
    }
    if (activeNow === mainFile) {
      // Through the shared store so both editor faces resync.
      useEditorStore.getState().loadContent(next);
    }
    useProjectStore.getState().markDirty(mainFile, next);
    onOpenChange(false);
  }

  const classPreset =
    draft !== null && CLASS_PRESETS.includes(draft.className)
      ? draft.className
      : CUSTOM;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCog className="size-4" />
            {t("Document settings")}
          </DialogTitle>
        </DialogHeader>
        <label className="flex flex-col gap-1 text-xs">
          {t("TeX engine")}
          <Select
            value={engine}
            onValueChange={(value) => setEngine(value as EngineChoice)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ENGINES.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {engine === "auto" && (
            <span className="text-muted-foreground">
              {rich(
                "Reads a <0>% !TEX program</0> line, else uses XeLaTeX when the preamble loads fontspec, else pdfLaTeX.",
                [(c) => <span className="font-mono">{c}</span>],
              )}
            </span>
          )}
        </label>
        {draft === null || !available ? (
          <p className="text-sm text-muted-foreground">
            {mainFile === null
              ? t("This project has no main file.")
              : t("No configurable document class found in {mainFile}.", { mainFile })}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs">
                {t("Class")}
                <Select
                  value={classPreset}
                  onValueChange={(value) => {
                    if (value !== CUSTOM) set("className", value);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CLASS_PRESETS.map((preset) => (
                      <SelectItem key={preset} value={preset}>
                        {preset}
                      </SelectItem>
                    ))}
                    <SelectItem value={CUSTOM}>{t("Custom…")}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                {t("Font size")}
                <Select
                  value={draft.fontSize === "" ? "default" : draft.fontSize}
                  onValueChange={(value) =>
                    set("fontSize", value === "default" ? "" : value)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">{t("Class default")}</SelectItem>
                    <SelectItem value="10pt">{t("10pt")}</SelectItem>
                    <SelectItem value="11pt">{t("11pt")}</SelectItem>
                    <SelectItem value="12pt">{t("12pt")}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                {t("Paper")}
                <Select
                  value={draft.paper === "" ? "default" : draft.paper}
                  onValueChange={(value) =>
                    set("paper", value === "default" ? "" : value)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">{t("Class default")}</SelectItem>
                    <SelectItem value="a4paper">A4</SelectItem>
                    <SelectItem value="letterpaper">{t("Letter")}</SelectItem>
                    <SelectItem value="a5paper">A5</SelectItem>
                    <SelectItem value="legalpaper">{t("Legal")}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                {t("Layout")}
                <Select
                  value={draft.twoColumn ? "twocolumn" : "onecolumn"}
                  onValueChange={(value) => set("twoColumn", value === "twocolumn")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="onecolumn">{t("One column")}</SelectItem>
                    <SelectItem value="twocolumn">{t("Two columns")}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </div>
            {classPreset === CUSTOM && (
              <label className="flex flex-col gap-1 text-xs">
                {t("Custom class")}
                <Input
                  value={draft.className}
                  onChange={(e) => set("className", e.target.value)}
                  placeholder={t("IEEEtran, acmart, …")}
                />
              </label>
            )}
            <label className="flex flex-col gap-1 text-xs">
              {t("Other class options")}
              <Input
                value={draft.customOptions}
                onChange={(e) => set("customOptions", e.target.value)}
                placeholder={t("twoside, fleqn, …")}
              />
            </label>
            <div className="flex items-center justify-between rounded-lg border px-3 py-2">
              <div>
                <p className="text-xs font-medium">{t("Draft mode")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("No floats, single spacing for review copies")}
                </p>
              </div>
              <Switch checked={draft.draft} onCheckedChange={(v) => set("draft", v)} />
            </div>
            {draft.suggestionsInPdf !== null && (
              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <div>
                  <p className="text-xs font-medium">
                    {t("Show suggestions in the PDF")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("Off: the PDF shows the text with every suggestion accepted")}
                  </p>
                </div>
                <Switch
                  checked={draft.suggestionsInPdf}
                  aria-label={t("Show suggestions in the PDF")}
                  onCheckedChange={(v) => set("suggestionsInPdf", v)}
                />
              </div>
            )}
            <div className="flex flex-col gap-2 rounded-lg border px-3 py-2.5">
              <p className="text-xs font-medium">{t("Title metadata")}</p>
              <Input
                value={draft.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder={t("Title (\\title{…})")}
              />
              <Input
                value={draft.author}
                onChange={(e) => set("author", e.target.value)}
                placeholder={t("Author (\\author{…})")}
              />
              <Input
                value={draft.date}
                onChange={(e) => set("date", e.target.value)}
                placeholder={t("Date (\\date{…})")}
              />
              {titleProblem !== null && (
                <p role="alert" className="text-xs text-destructive">
                  {titleProblem}
                </p>
              )}
            </div>
            <button
              type="button"
              className="flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm hover:bg-accent/50"
              onClick={() => {
                onOpenChange(false);
                useDialogsStore.getState().setPackagesDialogOpen(true);
              }}
            >
              <span>
                {tn(draft.packageCount, "{count} package", "{count} packages")}
              </span>
              <span className="text-xs text-muted-foreground">
                {t("Manage packages →")}
              </span>
            </button>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button
            size="sm"
            disabled={
              projectPath === null ||
              ((draft === null || !available) && engine === savedEngine)
            }
            onClick={() => void save()}
          >
            {t("Save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
