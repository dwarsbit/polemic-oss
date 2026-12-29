import { errorText } from "@/lib/error-text";
import { useRef, useState, type MouseEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ellipsis,
  FileDiff,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  User,
} from "lucide-react";
import { OnlineSnapshotDialog, restoreOnline } from "@/components/OnlineSnapshotDialog";
import { SectionHeader } from "@/components/SectionHeader";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { snapshotComment, snapshotDays, snapshotTime } from "@/lib/online-snapshots";
import {
  shareDeleteSnapshot,
  shareHistory,
  shareInfo,
  shareRenameSnapshot,
  shareTakeSnapshot,
  type HistorySnapshot,
} from "@/lib/tauri";
import { useDialogsStore } from "@/store/dialogs";
import { useLinkStore } from "@/store/link";
import { useProjectStore } from "@/store/project";
import { t } from "@scholarkit/i18n";
import { openContextMenu, showMenu, type MenuItem } from "@scholarkit/menu";

/** The longest name the server takes. */
const NAME_MAX = 100;
const ICON = "size-4! text-muted-foreground";

/**
 * Keeps the project as it is now on the server. Unsaved edits are saved
 * first; on the desktop, the folder's changes then go up.
 */
async function takeOnline(dir: string, name: string | null): Promise<void> {
  await useProjectStore.getState().flushBuffers();
  const link = useLinkStore.getState();
  if (link.dir === dir) await link.syncNow();
  await shareTakeSnapshot(dir, name);
}

/** The Take snapshot button, with a box for an optional name under it. */
function TakeSnapshot({ dir, onTaken }: { dir: string; onTaken: () => Promise<void> }) {
  const open = useDialogsStore((s) => s.takeSnapshotOpen);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function change(next: boolean) {
    setName("");
    setError(null);
    useDialogsStore.getState().setTakeSnapshotOpen(next);
  }

  async function take() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await takeOnline(dir, name.trim() || null);
      await onTaken();
      change(false);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-6 aria-expanded:bg-accent"
          title={t("Take a snapshot")}
        >
          <Plus className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 gap-0 p-3">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void take();
          }}
        >
          <label htmlFor="snapshot-name" className="mb-1.5 block text-xs font-medium">
            {t("Name (optional)")}
          </label>
          <Input
            id="snapshot-name"
            autoFocus
            autoComplete="off"
            maxLength={NAME_MAX}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-7 px-2 text-[13px] md:text-[13px]"
          />
          {error && <p className="mt-1.5 text-xs text-destructive">{error}</p>}
          <div className="mt-2.5 flex justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-[13px]"
              onClick={() => change(false)}
            >
              {t("Cancel")}
            </Button>
            <Button type="submit" size="sm" className="text-[13px]" disabled={busy}>
              {t("Take snapshot")}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/** The row's name while someone changes it: Enter or leaving saves, Escape doesn't. */
function RenameBox({
  name,
  onDone,
}: {
  name: string;
  onDone: (name: string | null) => void;
}) {
  const done = useRef(false);
  const finish = (value: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(value);
  };
  return (
    <Input
      autoFocus
      autoComplete="off"
      aria-label={t("Name")}
      defaultValue={name}
      maxLength={NAME_MAX}
      className="h-7 px-2 text-[13px] md:text-[13px]"
      onFocus={(event) => event.target.select()}
      onBlur={(event) => finish(event.target.value.trim())}
      onKeyDown={(event) => {
        if (event.key === "Enter") finish(event.currentTarget.value.trim());
        if (event.key === "Escape") finish(null);
      }}
    />
  );
}

/**
 * The shared project's snapshots on the server: one an hour while
 * anyone works on it, the ones people take themselves, the published
 * ones, and the project as it was before each restore. Everyone in the
 * project sees them; the owner and editors take them, and restore the
 * project or single files for everyone.
 */
export function OnlineSnapshotsPanel({ label }: { label: string }) {
  const dir = useProjectStore((s) => s.project?.path ?? null);
  const queryClient = useQueryClient();
  const [restoreTarget, setRestoreTarget] = useState<HistorySnapshot | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HistorySnapshot | null>(null);
  const [diffTarget, setDiffTarget] = useState<HistorySnapshot | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const history = useQuery({
    queryKey: ["online-snapshots", dir],
    queryFn: () => shareHistory(dir!),
    enabled: dir !== null,
    refetchOnWindowFocus: true,
    // Automatic ones show up while the panel is open.
    refetchInterval: 5 * 60_000,
  });
  const info = useQuery({
    queryKey: ["online-snapshots-info", dir],
    queryFn: () => shareInfo(dir!),
    enabled: dir !== null,
  });
  const writable = info.data?.writable ?? false;
  const reload = () =>
    queryClient.invalidateQueries({ queryKey: ["online-snapshots", dir] });

  /** Runs what a dialog asked about, and closes it when that worked. */
  async function confirm(action: () => Promise<void>) {
    setDialogError(null);
    setBusy(true);
    try {
      await action();
      setRestoreTarget(null);
      setDeleteTarget(null);
      await reload();
    } catch (e) {
      setDialogError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function rename(snap: HistorySnapshot, name: string | null) {
    setRenaming(null);
    if (!dir || name === null || name === (snap.name ?? "")) return;
    setError(null);
    try {
      await shareRenameSnapshot(dir, snap.id, name || null);
      await reload();
    } catch (e) {
      setError(errorText(e));
    }
  }

  function entries(snap: HistorySnapshot): MenuItem[] {
    return [
      {
        label: t("See changes"),
        icon: <FileDiff className={ICON} />,
        onSelect: () => setDiffTarget(snap),
      },
      ...(writable
        ? [
            {
              label: t("Restore…"),
              icon: <RotateCcw className={ICON} />,
              onSelect: () => {
                setDialogError(null);
                setRestoreTarget(snap);
              },
            },
          ]
        : []),
      // What review links show stays.
      ...(writable && snap.kind !== "published"
        ? [
            "separator" as const,
            ...(snap.kind === "manual"
              ? [
                  {
                    label: snap.name ? t("Rename") : t("Add a name"),
                    icon: <Pencil className={ICON} />,
                    onSelect: () => setRenaming(snap.id),
                  },
                ]
              : []),
            {
              label: t("Delete…"),
              icon: <Trash2 className="size-4!" />,
              destructive: true,
              onSelect: () => {
                setDialogError(null);
                setDeleteTarget(snap);
              },
            },
          ]
        : []),
    ];
  }

  function menuUnder(event: MouseEvent<HTMLButtonElement>, snap: HistorySnapshot) {
    const { right, bottom } = event.currentTarget.getBoundingClientRect();
    showMenu({ x: right, y: bottom + 4, end: true, entries: entries(snap) });
  }

  const snapshots = history.data ?? [];

  return (
    <div className="flex h-full flex-col">
      <SectionHeader
        label={label}
        actions={writable && dir && <TakeSnapshot dir={dir} onTaken={reload} />}
      />
      <div className="flex-1 overflow-y-auto p-1.5">
        {error && <p className="px-2 pb-1 text-xs text-destructive">{error}</p>}
        {history.isError ? (
          <p className="px-2 text-xs text-destructive">{errorText(history.error)}</p>
        ) : history.isPending ? (
          <p className="px-2 text-xs text-muted-foreground">{t("Loading…")}</p>
        ) : snapshots.length === 0 ? (
          <p className="px-2 text-xs text-muted-foreground">{t("No snapshots yet")}</p>
        ) : (
          snapshotDays(snapshots).map(({ day, snapshots: ofDay }) => (
            <section key={ofDay[0].id} className="mb-1.5">
              <h3 className="px-2 pt-1 pb-1 text-2xs text-muted-foreground">{day}</h3>
              <ul>
                {ofDay.map((snap) => {
                  if (renaming === snap.id) {
                    return (
                      <li key={snap.id} className="py-0.5">
                        <RenameBox
                          name={snap.name ?? ""}
                          onDone={(name) => void rename(snap, name)}
                        />
                      </li>
                    );
                  }
                  return (
                    <li
                      key={snap.id}
                      className="group flex min-h-7 items-center gap-1 rounded-[5px] pr-1 hover:bg-accent"
                      onContextMenu={(event) => openContextMenu(event, entries(snap))}
                    >
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-[5px] px-2 py-1 text-left"
                        onClick={() => setDiffTarget(snap)}
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-1 text-[13px]">
                            {snapshotTime(snap.createdAt)}
                            {snap.kind === "manual" && (
                              <span title={t("Taken by hand")}>
                                <User
                                  className="size-3 text-muted-foreground"
                                  aria-hidden
                                />
                              </span>
                            )}
                          </span>
                          <span className="block truncate text-2xs text-muted-foreground">
                            {snapshotComment(snap)}
                          </span>
                        </span>
                      </button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
                        title={t("Options")}
                        aria-haspopup="menu"
                        onClick={(event) => menuUnder(event, snap)}
                      >
                        <Ellipsis className="size-3.5" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>

      <Dialog
        open={restoreTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRestoreTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Restore snapshot")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm">
            {t(
              "Restore the project to the snapshot from {date}? Everyone working on it gets the change, and comments stay as they are. The project as it is now is kept as a snapshot first, so you can undo this.",
              {
                date: restoreTarget
                  ? new Date(restoreTarget.createdAt).toLocaleString()
                  : "",
              },
            )}
          </p>
          {dialogError && <p className="text-xs text-destructive">{dialogError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRestoreTarget(null)}>
              {t("Cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => void confirm(() => restoreOnline(dir!, restoreTarget!.id))}
            >
              {t("Restore")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Delete snapshot")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm">
            {t(
              "Delete the snapshot “{name}” for everyone working on the project? The project itself stays as it is. You can't undo this.",
              {
                name: deleteTarget
                  ? deleteTarget.name ||
                    new Date(deleteTarget.createdAt).toLocaleString()
                  : "",
              },
            )}
          </p>
          {dialogError && <p className="text-xs text-destructive">{dialogError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              {t("Cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() =>
                void confirm(() => shareDeleteSnapshot(dir!, deleteTarget!.id))
              }
            >
              {t("Delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {diffTarget && dir && (
        <OnlineSnapshotDialog
          dir={dir}
          snapshot={diffTarget}
          writable={writable}
          onClose={() => setDiffTarget(null)}
        />
      )}
    </div>
  );
}
