import { errorText } from "@/lib/error-text";
import { cn } from "cn";
import { useState } from "react";
import { Eye, FolderOpen, Loader2, Play, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Input } from "@/components/ui/input";
import { AccountMenu } from "@/components/AccountMenu";
import { AskAssistantButton } from "@/components/Assistant";
import { DraftDialog } from "@/components/DraftDialog";
import { EditorFaceToggle } from "@/components/EditorFaceToggle";
import { PresenceAvatars } from "@/components/PresenceAvatars";
import { ShareButton } from "@/components/ShareButton";
import { HomeIcon } from "@/components/HomeIcon";
import { STOPLIGHT_WIDTH, hasTrafficLights, modKey } from "@/lib/platform";
import { isTauri } from "@/lib/tauri";
import { isWeb } from "@/lib/target";
import { usePreviewStore } from "@/store/preview";
import { useProjectStore } from "@/store/project";
import { useSettingsStore } from "@/store/settings";
import { t } from "@scholarkit/i18n";
/**
 * The persistent window header: Polemic's icon (the list of
 * Scholarkit's apps), the project's name (a click renames it) and, on the desktop, All projects on the left, the Visual/Code switch in the center, and the
 * preview, auto-compile and Compile controls on the right, then Share
 * and the account's avatar when signed in.
 */
export function TopBar() {
  const project = useProjectStore((s) => s.project);
  const status = usePreviewStore((s) => s.status);
  const compileNow = usePreviewStore((s) => s.compileNow);
  const autoCompile = usePreviewStore((s) => s.autoCompile);
  const toggleAutoCompile = usePreviewStore((s) => s.toggleAutoCompile);

  // Inline rename of the project (the folder is renamed on disk).
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);

  const showProjectControls = project !== null;
  const panelLayout = useSettingsStore((s) => s.panelLayout);
  const previewVisible = panelLayout?.["preview-visible"] !== 0;
  const togglePreview = () =>
    useSettingsStore.getState().persistPanelLayout({
      "preview-visible": previewVisible ? 0 : 1,
    });

  async function commitRename() {
    const trimmed = name.trim();
    setRenameError(null);
    if (!project || !trimmed || trimmed === project.name) {
      setRenaming(false);
      return;
    }
    try {
      await useProjectStore.getState().renameProject(trimmed);
      setRenaming(false);
    } catch (e) {
      setRenameError(errorText(e));
    }
  }

  function switchProject() {
    void useProjectStore
      .getState()
      .flushBuffers()
      .finally(() => useProjectStore.getState().closeProject());
  }

  return (
    <header
      className="relative flex h-11 shrink-0 items-center justify-between bg-transparent text-foreground"
      style={hasTrafficLights ? { paddingLeft: STOPLIGHT_WIDTH } : undefined}
      onPointerDown={(event) => {
        // Drag the window from the header: anywhere except its
        // interactive controls.
        if (event.button !== 0 || !isTauri()) return;
        if ((event.target as HTMLElement).closest("button, input, a, [role='menu']"))
          return;
        void import("@tauri-apps/api/window")
          .then(({ getCurrentWindow }) => getCurrentWindow().startDragging())
          .catch(() => undefined);
      }}
    >
      <div className="flex min-w-0 items-center gap-1 pl-3">
        <HomeIcon onClose={project ? switchProject : undefined} />
        {project &&
          (renaming ? (
            <Input
              autoFocus
              className="h-7 w-80 max-w-[40vw] px-1.5 text-sm font-semibold"
              value={name}
              title={renameError ?? undefined}
              aria-label={t("Project name")}
              aria-invalid={renameError !== null}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => void commitRename()}
              onKeyDown={(e) => {
                if (e.key === "Enter") void commitRename();
                if (e.key === "Escape") {
                  setRenameError(null);
                  setRenaming(false);
                }
              }}
            />
          ) : (
            // As in Cursive and Binder: a click on the name renames the project.
            <button
              type="button"
              title={t("Rename project")}
              onClick={() => {
                setName(project.name);
                setRenameError(null);
                setRenaming(true);
              }}
              className="h-7 max-w-80 min-w-0 truncate rounded-md px-1.5 text-left text-sm font-semibold hover:bg-accent"
            >
              {project.name}
            </button>
          ))}
        {project && !isWeb && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            title={t("All projects")}
            aria-label={t("All projects")}
            onClick={switchProject}
          >
            <FolderOpen />
          </Button>
        )}
        {renameError && (
          <span className="truncate text-xs text-destructive" title={renameError}>
            {renameError}
          </span>
        )}
      </div>
      {/* The Visual/Code switch sits in the window's center; the
          pointer-events wrapper keeps empty space clickable. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex h-full items-center justify-center">
        <div className="pointer-events-auto">
          <EditorFaceToggle />
        </div>
      </div>
      <div className="flex items-center gap-2 pr-3">
        {showProjectControls && <PresenceAvatars />}
        {showProjectControls && (
          <Button
            variant={previewVisible ? "secondary" : "ghost"}
            size="icon-sm"
            aria-pressed={previewVisible}
            onClick={togglePreview}
            title={
              previewVisible
                ? t("Hide PDF preview ({modKey}Shift+P)", { modKey })
                : t("Show PDF preview ({modKey}Shift+P)", { modKey })
            }
          >
            <Eye className={previewVisible ? undefined : "text-muted-foreground"} />
          </Button>
        )}
        {showProjectControls && (
          <ButtonGroup>
            <Button
              variant="outline"
              size="icon-sm"
              className="relative"
              aria-pressed={autoCompile}
              onClick={toggleAutoCompile}
              title={
                autoCompile
                  ? t("Auto-compile on save (on)")
                  : t("Auto-compile on save (off)")
              }
            >
              <Zap
                className={
                  autoCompile ? "text-tint-foreground" : "text-muted-foreground"
                }
              />
              <span
                aria-hidden
                className={cn(
                  "absolute top-[3px] right-[3px] size-1.5 rounded-full ring-2",
                  autoCompile
                    ? "bg-success ring-success/30"
                    : "bg-muted-foreground/50 ring-muted-foreground/20",
                )}
              />
            </Button>
            <Button
              variant="outline"
              size="sm"
              title={t("Compile ({modKey}Shift+R)", { modKey })}
              onClick={() => void compileNow()}
              disabled={status === "compiling"}
            >
              {status === "compiling" ? <Loader2 className="animate-spin" /> : <Play />}
              {t("Compile")}
            </Button>
          </ButtonGroup>
        )}
        {showProjectControls && (
          <Button
            variant="outline"
            size="sm"
            title={t("Draft a talk or a poster from this paper")}
            onClick={() => setDrafting(true)}
          >
            <Sparkles />
            <span className="hidden xl:inline">{t("Draft talk or poster")}</span>
          </Button>
        )}
        {showProjectControls && <ShareButton />}
        {showProjectControls && <AskAssistantButton />}
        <AccountMenu />
      </div>
      {showProjectControls && (
        <DraftDialog open={drafting} onOpenChange={setDrafting} />
      )}
    </header>
  );
}
