import { BookMarked, FileText, Folder, Pencil, Star, Trash2 } from "lucide-react";
import type { FileEntry } from "@/lib/tauri";
import { isTauri, readAsset } from "@/lib/tauri";
import { startAssetDrag, wasDragged } from "@/lib/editor-drag";
import { cn } from "@/lib/utils";
import { useProjectStore } from "@/store/project";
import { t } from "@scholarkit/i18n";
import { openContextMenu, type MenuItem } from "@scholarkit/menu";

export type FileStatus = "added" | "changed" | "ignored";

const STATUS_CLASS: Record<FileStatus, string> = {
  added: "text-success",
  changed: "text-info",
  ignored: "text-warning",
};

/** Saves one project file through the browser. */
async function download(path: string) {
  const project = useProjectStore.getState().project;
  if (!project) return;
  const bytes = await readAsset(project.path, path);
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>]));
  const link = document.createElement("a");
  link.href = url;
  link.download = path.split("/").pop() ?? path;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The parent folder path of a file, or null when it is at the root. */
function parentDirOf(path: string): string | null {
  const parts = path.split("/");
  parts.pop();
  return parts.length > 0 ? parts.join("/") : null;
}

interface FileTreeProps {
  entries: FileEntry[];
  depth?: number;
  /** dir is the folder to create in: null means the project root. */
  onNewFile: (dir: string | null) => void;
  onNewFolder: (dir: string | null) => void;
  onRename: (entry: FileEntry) => void;
  onDelete: (entry: FileEntry) => void;
  onSetMain: (entry: FileEntry) => void;
  statusOf?: (path: string) => FileStatus | undefined;
}

export function FileTree({
  entries,
  depth = 0,
  onNewFile,
  onNewFolder,
  onRename,
  onDelete,
  onSetMain,
  statusOf,
}: FileTreeProps) {
  const activeFile = useProjectStore((s) => s.activeFile);
  const mainFile = useProjectStore((s) => s.mainFile);
  const openFile = useProjectStore((s) => s.openFile);

  // The right-click menu: new files in the row's folder, then what the row's buttons do.
  function openMenu(event: React.MouseEvent, entry: FileEntry) {
    const dir = entry.isDir ? entry.path : parentDirOf(entry.path);
    const items: MenuItem[] = [
      { label: t("New file…"), onSelect: () => onNewFile(dir) },
      { label: t("New folder…"), onSelect: () => onNewFolder(dir) },
      "separator",
    ];
    if (!entry.isDir) {
      if (entry.path.endsWith(".tex")) {
        items.push({
          label: t("Set as main file"),
          disabled: mainFile === entry.path,
          onSelect: () => onSetMain(entry),
        });
      }
      // The desktop app keeps its files in a folder on the computer already.
      if (!isTauri()) {
        items.push({ label: t("Download"), onSelect: () => void download(entry.path) });
      }
    }
    items.push({ label: t("Rename…"), onSelect: () => onRename(entry) }, "separator", {
      label: t("Delete…"),
      destructive: true,
      onSelect: () => onDelete(entry),
    });
    openContextMenu(event, items);
  }

  return (
    <ul className="text-xs">
      {entries.map((entry) =>
        entry.isDir ? (
          <li key={entry.path}>
            <details open>
              <summary
                className="group flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 hover:bg-accent"
                style={{ paddingLeft: 8 + depth * 12 }}
                onContextMenu={(event) => openMenu(event, entry)}
              >
                <Folder className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{entry.name}</span>
                <span className="ml-auto hidden items-center gap-0.5 group-hover:flex">
                  <ActionButton title={t("Rename")} onClick={() => onRename(entry)}>
                    <Pencil className="size-3" />
                  </ActionButton>
                  <ActionButton title={t("Delete")} onClick={() => onDelete(entry)}>
                    <Trash2 className="size-3" />
                  </ActionButton>
                </span>
              </summary>
              <FileTree
                entries={entry.children}
                depth={depth + 1}
                onNewFile={onNewFile}
                onNewFolder={onNewFolder}
                onRename={onRename}
                onDelete={onDelete}
                onSetMain={onSetMain}
                statusOf={statusOf}
              />
            </details>
          </li>
        ) : (
          <li key={entry.path}>
            <div
              className={cn(
                "group flex h-7 w-full items-center gap-1.5 rounded-md px-2",
                activeFile === entry.path ? "bg-tint-soft" : "hover:bg-accent",
              )}
              style={{ paddingLeft: 8 + depth * 12 }}
              onContextMenu={(event) => openMenu(event, entry)}
            >
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                onClick={() => {
                  if (wasDragged()) return;
                  void openFile(entry.path);
                }}
                onPointerDown={(event) => startAssetDrag(entry.path, event)}
              >
                {entry.path.endsWith(".bib") ? (
                  <BookMarked className="size-3.5 shrink-0 text-muted-foreground" />
                ) : (
                  <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                )}
                <span
                  className={cn(
                    "truncate",
                    statusOf &&
                      statusOf(entry.path) &&
                      STATUS_CLASS[statusOf(entry.path)!],
                  )}
                >
                  {entry.name}
                </span>
              </button>
              {mainFile === entry.path && (
                <Star className="size-3 shrink-0 fill-warning text-warning" />
              )}
              <span className="hidden items-center gap-0.5 group-hover:flex">
                {entry.path.endsWith(".tex") && mainFile !== entry.path && (
                  <ActionButton
                    title={t("Set as main file")}
                    onClick={() => onSetMain(entry)}
                  >
                    <Star className="size-3" />
                  </ActionButton>
                )}
                <ActionButton title={t("Rename")} onClick={() => onRename(entry)}>
                  <Pencil className="size-3" />
                </ActionButton>
                <ActionButton title={t("Delete")} onClick={() => onDelete(entry)}>
                  <Trash2 className="size-3" />
                </ActionButton>
              </span>
            </div>
          </li>
        ),
      )}
    </ul>
  );
}

function ActionButton({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {children}
    </button>
  );
}
