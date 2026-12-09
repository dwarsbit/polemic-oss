import { errorText } from "@/lib/error-text";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FilePlus2, FolderPlus } from "lucide-react";
import { FileTree } from "@/components/FileTree";
import { SectionHeader } from "@/components/SectionHeader";
import { useDocumentOrder } from "@/hooks/useDocumentOrder";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { sortTreeByDocumentOrder } from "@/lib/doc-structure";
import { gitIgnored, gitStatus, isTauri, type FileEntry } from "@/lib/tauri";
import { showNativeContextMenu } from "@/lib/native-menu";
import { resolveVersionControl, useSettingsStore } from "@/store/settings";
import { useProjectStore } from "@/store/project";
import { t } from "@scholarkit/i18n";
import { isExtractPath } from "@scholarkit/search/extract";
import { rich } from "@scholarkit/i18n/react";

type DialogKind = null | "newFile" | "newFolder" | "rename" | "delete";

/** A file tree without the text Scholarkit apps read from pictures (`.scholarkit-text.md`). */
function withoutExtracts(entries: FileEntry[]): FileEntry[] {
  return entries
    .filter((entry) => entry.isDir || !isExtractPath(entry.path))
    .map((entry) =>
      entry.isDir ? { ...entry, children: withoutExtracts(entry.children) } : entry,
    );
}

/** Append .tex to extensionless names (new files, or renames of .tex files). */
function ensureTexExtension(path: string, wasTex = true): string {
  if (!path.includes(".")) {
    return wasTex ? `${path}.tex` : path;
  }
  return path;
}

export function FilesPanel() {
  const files = useProjectStore((s) => s.files);
  const project = useProjectStore((s) => s.project);
  const versionControl = useSettingsStore((s) => resolveVersionControl(s));
  const order = useDocumentOrder();

  const gitEnabled = versionControl === "git" && project !== null;
  const { data: status } = useQuery({
    queryKey: ["git-status", project?.path],
    queryFn: () => gitStatus(project!.path),
    enabled: gitEnabled,
  });
  const { data: ignored } = useQuery({
    queryKey: ["git-ignored", project?.path],
    queryFn: () => gitIgnored(project!.path),
    enabled: gitEnabled,
  });

  const statusOf = useMemo(() => {
    const map = new Map<string, "added" | "changed" | "ignored">();
    for (const entry of status?.entries ?? []) {
      map.set(entry.path, entry.x === "?" || entry.x === "A" ? "added" : "changed");
    }
    for (const path of ignored ?? []) {
      map.set(path, "ignored");
    }
    return (path: string) => map.get(path);
  }, [status, ignored]);

  // Display order: .tex files (and directories containing them) sorted
  // by their position in the document; everything else keeps its order.
  // The text a Scholarkit app read from a picture stays out of sight.
  const sortedFiles = useMemo(() => {
    const positionOf = new Map<string, number>();
    (order ?? []).forEach((path, index) => positionOf.set(path, index));
    return sortTreeByDocumentOrder(withoutExtracts(files), positionOf);
  }, [files, order]);

  const [dialogKind, setDialogKind] = useState<DialogKind>(null);
  const [entryName, setEntryName] = useState("");
  const [target, setTarget] = useState<FileEntry | null>(null);
  /** Folder path new entries are created in; null means the project root. */
  const [targetDir, setTargetDir] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);

  function openDialog(
    kind: Exclude<DialogKind, null>,
    opts?: { target?: FileEntry; name?: string; dir?: string | null },
  ) {
    setDialogError(null);
    setTarget(opts?.target ?? null);
    setTargetDir(opts?.dir ?? null);
    setEntryName(opts?.name ?? "");
    setDialogKind(kind);
  }

  async function handleConfirm() {
    const store = useProjectStore.getState();
    const raw = entryName.trim();
    const path = targetDir !== null ? `${targetDir}/${raw}` : raw;
    try {
      switch (dialogKind) {
        case "newFile":
          if (raw) {
            const name = ensureTexExtension(raw);
            await store.createEntry(
              targetDir !== null ? `${targetDir}/${name}` : name,
              false,
            );
          }
          break;
        case "newFolder":
          if (raw) await store.createEntry(path, true);
          break;
        case "rename": {
          const entry = target as FileEntry;
          const wasTex = entry?.path.endsWith(".tex") ?? false;
          if (entry && raw && raw !== entry.path)
            await store.renameEntry(entry.path, ensureTexExtension(raw, wasTex));
          break;
        }
        case "delete": {
          const entry = target as FileEntry;
          if (entry) await store.deleteEntry(entry.path);
          break;
        }
      }
      setDialogKind(null);
    } catch (e) {
      setDialogError(errorText(e));
    }
  }

  return (
    <div className="flex h-full flex-col">
      <SectionHeader
        label={t("Files")}

        actions={
          <div className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              title={t("New file")}
              onClick={() => openDialog("newFile")}
            >
              <FilePlus2 className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              title={t("New folder")}
              onClick={() => openDialog("newFolder")}
            >
              <FolderPlus className="size-3.5" />
            </Button>
          </div>
        }
      />
      <div
        className="flex-1 overflow-y-auto p-1.5"
        onContextMenu={(event) => {
          // Empty area: create at the project root (row handlers stop
          // propagation before this fires).
          if (!isTauri()) return;
          event.preventDefault();
          void showNativeContextMenu([
            {
              id: "new-file",
              text: t("New File"),
              action: () => openDialog("newFile"),
            },
            {
              id: "new-folder",
              text: t("New Folder"),
              action: () => openDialog("newFolder"),
            },
          ]);
        }}
      >
        {files.length === 0 ? (
          <p className="px-2 py-1 text-xs text-muted-foreground">
            {t("No files yet. Create one with the buttons above.")}
          </p>
        ) : (
          <FileTree
            entries={sortedFiles}
            statusOf={gitEnabled ? statusOf : undefined}
            onNewFile={(dir) => openDialog("newFile", { dir })}
            onNewFolder={(dir) => openDialog("newFolder", { dir })}
            onRename={(entry) =>
              openDialog("rename", { target: entry, name: entry.path })
            }
            onDelete={(entry) => openDialog("delete", { target: entry })}
            onSetMain={(entry) =>
              void useProjectStore.getState().setMainFile(entry.path)
            }
          />
        )}
      </div>

      {/* --- dialogs --- */}
      <Dialog
        open={dialogKind !== null}
        onOpenChange={(open) => {
          if (!open) setDialogKind(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialogKind === "newFile" && t("New file")}
              {dialogKind === "newFolder" && t("New folder")}
              {dialogKind === "rename" && t("Rename")}
              {dialogKind === "delete" && t("Delete")}
            </DialogTitle>
          </DialogHeader>
          {dialogKind === "delete" ? (
            <p className="text-sm">
              {rich(
                "Move <0>{path}</0> to the trash? You can restore it from there.",
                [(c) => <span className="font-medium">{c}</span>],
                { path: (target as FileEntry)?.path },
              )}
            </p>
          ) : (
            <Input
              autoFocus
              placeholder={
                dialogKind === "newFolder"
                  ? targetDir !== null
                    ? `${targetDir}/chapters`
                    : "chapters"
                  : targetDir !== null
                    ? `${targetDir}/intro.tex`
                    : "chapters/intro.tex"
              }
              value={entryName}
              onChange={(e) => setEntryName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleConfirm();
              }}
            />
          )}
          {dialogError && <p className="text-xs text-destructive">{dialogError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogKind(null)}>
              {t("Cancel")}
            </Button>
            <Button
              variant={dialogKind === "delete" ? "destructive" : "default"}
              disabled={dialogKind !== "delete" && entryName.trim() === ""}
              onClick={() => void handleConfirm()}
            >
              {dialogKind === "delete" && t("Delete")}
              {dialogKind === "rename"
                ? t("Rename")
                : dialogKind !== "delete" && t("Create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
