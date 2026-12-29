import { useEffect, useRef, useState } from "react";
import {
  BookOpenCheck,
  Camera,
  CloudBackup,
  FileDiff,
  GitBranch,
  History,
  Info,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { Group, Panel, Separator, usePanelRef } from "react-resizable-panels";
import {
  AssistantDock,
  AssistantFloatingLayer,
  AssistantMenuLayer,
} from "@/components/Assistant";
import { CitationCheckDock } from "@/components/CitationCheck";
import { DraftBanner } from "@/components/DraftBanner";
import { CommentDialog } from "@/components/CommentDialog";
import { CommentsPanel } from "@/components/CommentsPanel";
import { IncludeBreadcrumbs } from "@/components/IncludeBreadcrumbs";
import { IssuesPanel } from "@/components/IssuesPanel";
import type { IssuesTool } from "@/components/IssuesPanel";
import { watchCompileFailures } from "@/lib/show-issue";
import { LatexEditor } from "@/components/LatexEditor";
import { BibFileEditor } from "@/components/BibFileEditor";
import { LeftRail } from "@/components/LeftRail";
import { PreviewPane } from "@/components/PreviewPane";
import { PropertiesPanel } from "@/components/PropertiesPanel";
import { ReferenceAlert, ReferencesProvider } from "@/components/References";
import { RightRail } from "@/components/RightRail";
import { SearchPanel } from "@/components/SearchPanel";
import { Sidebar } from "@/components/Sidebar";
import type { LeftTab } from "@/components/Sidebar";
import { GitPanel } from "@/components/GitPanel";
import { HistoryPanel } from "@/components/HistoryPanel";
import { OnlineSnapshotsPanel } from "@/components/OnlineSnapshotsPanel";
import { SnapshotsPanel } from "@/components/SnapshotsPanel";
import { SuggestionsPanel } from "@/components/SuggestionsPanel";
import { StatusBar } from "@/components/StatusBar";
import { TabsBar } from "@/components/TabsBar";
import { EditorToolbar } from "@/components/EditorToolbar";
import { VisualTexEditor } from "@/components/VisualTexEditor";
import { setMenuCheckSource, syncMenuChecks } from "@/lib/menu-checks";
import { runPanelCommand, setPanelCommandHandler } from "@/lib/panel-commands";
import { setCommentDialogHandler, type CommentTarget } from "@/lib/editor-comments";
import { useAssistantStore } from "@/store/assistant";
import { useCommentsStore } from "@/store/comments";
import { useProjectStore } from "@/store/project";
import { useReviewCommentPull } from "@/hooks/useReviewCommentPull";
import { resolveVersionControl, useSettingsStore } from "@/store/settings";
import { useUiStore } from "@/store/ui";
import { useEditorStore } from "@/store/editor";
import { useLinkStore } from "@/store/link";
import { hasConflictMarkers } from "@/lib/conflict-markers";
import { features, isWeb } from "@/lib/target";
import { cn } from "cn";
import { t } from "@scholarkit/i18n";

const COLUMN_PANEL_IDS = ["navigator", "editor", "preview", "properties"];
const ROW_PANEL_IDS = ["columns", "issues"];

/** Panels float as white cards on the window backdrop. */
const CARD = "h-full overflow-hidden rounded-xl border bg-card shadow-sm";
/** Resize handles live in the backdrop gap between cards. */
const HANDLE_X = "w-2 rounded bg-transparent hover:bg-primary/20";
const HANDLE_Y = "h-2 w-full rounded bg-transparent hover:bg-primary/20";

type RightTab =
  | "version-control"
  | "online-snapshots"
  | "history"
  | "comments"
  | "suggestions"
  | "assistant"
  | "citations"
  | "properties";

function pickLayout(
  all: Record<string, number> | null,
  ids: string[],
): Record<string, number> | undefined {
  if (!all) return undefined;
  const picked = Object.fromEntries(
    ids.filter((id) => all[id] !== undefined).map((id) => [id, all[id]]),
  );
  return Object.keys(picked).length === ids.length ? picked : undefined;
}

/** Keeps the list of work in the background off a right column of this width. */
const moveTaskTray = (column: number) =>
  document.documentElement.style.setProperty(
    "--task-tray-right",
    // The strip of icons and the gaps around the column.
    `${Math.round(column) + 60}px`,
  );

export function EditorView() {
  const panelLayout = useSettingsStore((s) => s.panelLayout);
  const persistPanelLayout = useSettingsStore((s) => s.persistPanelLayout);
  // The PDF preview is optional; hidden panels restore hidden.
  const previewVisible = panelLayout?.["preview-visible"] !== 0;
  const togglePreview = () =>
    useSettingsStore.getState().persistPanelLayout({
      "preview-visible": previewVisible ? 0 : 1,
    });
  const versionControl = useSettingsStore((s) => resolveVersionControl(s));

  const navigatorRef = usePanelRef();
  const propertiesRef = usePanelRef();
  const issuesRef = usePanelRef();
  const [navigatorOpen, setNavigatorOpen] = useState(true);
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  const [issuesOpen, setIssuesOpen] = useState(true);
  const [navigatorTab, setNavigatorTab] = useState<LeftTab>("files");
  const [rightTab, setRightTab] = useState<RightTab>(
    features.versionControl ? "version-control" : "comments",
  );
  const linkedDir = useLinkStore((s) => s.dir);
  const [issuesTool, setIssuesTool] = useState<IssuesTool>("issues");
  const activeFile = useProjectStore((s) => s.activeFile);
  const readOnly = useProjectStore((s) => s.project?.readOnly ?? null);
  const projectPath = useProjectStore((s) => s.project?.path ?? null);
  // The list of work in the background stands beside the right column, above the status bar.
  useEffect(() => {
    document.documentElement.style.setProperty("--task-tray-bottom", "44px");
    return () => {
      document.documentElement.style.removeProperty("--task-tray-bottom");
      document.documentElement.style.removeProperty("--task-tray-right");
    };
  }, []);
  // The assistant's conversation belongs to one project.
  useEffect(() => {
    useAssistantStore.getState().syncProject(projectPath);
  }, [projectPath]);
  const assistantLayout = useSettingsStore((s) => s.assistantLayout);
  // .bib files edit through their own two-faced editor.
  const activeFileIsBib = activeFile !== null && activeFile.endsWith(".bib");
  const activeFileIsTex = activeFile !== null && activeFile.endsWith(".tex");
  const texEditorModeChosen = useUiStore((s) => s.texEditorMode);
  // A file with git conflict markers stays in the Code view: the
  // markers are resolved there, and the Visual face cannot parse them.
  const conflicted = useEditorStore((s) => hasConflictMarkers(s.content));
  const texEditorMode = conflicted ? "code" : texEditorModeChosen;
  const texVisual = activeFileIsTex && texEditorMode === "visual";
  const bibEditorMode = useUiStore((s) => s.bibEditorMode);
  /** The active file's face, or null for kinds without one. */
  const face = activeFileIsTex ? texEditorMode : activeFileIsBib ? bibEditorMode : null;

  // The server's snapshots: the only ones in the browser, and next to
  // this computer's for a project that syncs with the account.
  const onlineSnapshots = isWeb
    ? t("Snapshots")
    : projectPath !== null && linkedDir === projectPath
      ? t("Online snapshots")
      : null;
  // Floating, the assistant has no tab: the panel shows the first one.
  const shownRightTab: RightTab =
    rightTab === "assistant" && assistantLayout !== "docked"
      ? features.versionControl
        ? "version-control"
        : "comments"
      : rightTab;
  const rightTabs = [
    ...(features.versionControl
      ? [
          {
            id: "version-control" as const,
            label: versionControl === "git" ? t("Git") : t("Snapshots"),
            icon: versionControl === "git" ? GitBranch : Camera,
          },
        ]
      : []),
    ...(features.versionControl && versionControl === "git"
      ? [{ id: "history" as const, label: t("History"), icon: History }]
      : []),
    ...(onlineSnapshots
      ? [
          {
            id: "online-snapshots" as const,
            label: onlineSnapshots,
            icon: isWeb ? Camera : CloudBackup,
          },
        ]
      : []),
    { id: "comments" as const, label: t("Comments"), icon: MessageSquare },
    { id: "suggestions" as const, label: t("Suggestions"), icon: FileDiff },
    // Floating, the assistant sits over the editor; docked, it has its tab here.
    ...(assistantLayout === "docked"
      ? [{ id: "assistant" as const, label: t("Assistant"), icon: Sparkles }]
      : []),
    {
      id: "citations" as const,
      label: t("Check"),
      icon: BookOpenCheck,
      badge: <ReferenceAlert />,
    },
    { id: "properties" as const, label: t("Properties"), icon: Info },
  ];

  // Start with the properties column collapsed unless a layout was
  // restored. The panels' onResize callbacks keep the open/closed state
  // in sync.
  useEffect(() => {
    if (useSettingsStore.getState().panelLayout?.["properties"] === undefined) {
      propertiesRef.current?.collapse();
    }
  }, [propertiesRef]);

  // The dashboard's Comments widget opens a project on its comments, the tab the browser's
  // editor starts on (rightTab).
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("panel") !== "comments") return;
    url.searchParams.delete("panel");
    window.history.replaceState(window.history.state, "", url);
    propertiesRef.current?.expand();
  }, [propertiesRef]);

  /** JetBrains-style rail clicks: the active icon of an open dock hides
   *  it, any other icon switches the panel and shows it. */
  function selectNavigatorTab(tab: LeftTab) {
    if (navigatorOpen && tab === navigatorTab) {
      navigatorRef.current?.collapse();
      return;
    }
    setNavigatorTab(tab);
    if (!navigatorOpen) navigatorRef.current?.expand();
  }

  function selectRightTab(tab: string) {
    const next = tab as RightTab;
    if (propertiesOpen && next === shownRightTab) {
      propertiesRef.current?.collapse();
      return;
    }
    if (next === "assistant") {
      runPanelCommand("show-assistant");
      return;
    }
    if (next === "citations") {
      runPanelCommand("show-citation-check");
      return;
    }
    setRightTab(next);
    if (!propertiesOpen) propertiesRef.current?.expand();
  }

  function selectIssuesTool(tool: IssuesTool) {
    if (issuesOpen && tool === issuesTool) {
      issuesRef.current?.collapse();
      return;
    }
    setIssuesTool(tool);
    if (!issuesOpen) issuesRef.current?.expand();
  }

  function showIssues() {
    setIssuesTool("issues");
    if (!issuesOpen) issuesRef.current?.expand();
  }

  // Issues comes up by itself when compiles start to fail, unless the
  // dock is busy with something else (search, the log).
  const issuesOpenNow = useRef(issuesOpen);
  useEffect(() => {
    issuesOpenNow.current = issuesOpen;
  });
  useEffect(
    () =>
      watchCompileFailures(() => {
        if (issuesOpenNow.current) return;
        setIssuesTool("issues");
        issuesRef.current?.expand();
      }),
    [issuesRef],
  );

  function toggleNavigator() {
    const panel = navigatorRef.current;
    if (!panel) return;
    if (navigatorOpen) {
      panel.collapse();
    } else {
      panel.expand();
    }
  }

  function toggleProperties() {
    const panel = propertiesRef.current;
    if (!panel) return;
    if (propertiesOpen) {
      panel.collapse();
    } else {
      panel.expand();
    }
  }

  function toggleIssues() {
    const panel = issuesRef.current;
    if (!panel) return;
    if (issuesOpen) {
      panel.collapse();
    } else {
      panel.expand();
    }
  }

  // Comments: load on open, host the add/edit dialog, and bring in
  // reviewers' comments while the project is shared.
  const [commentTarget, setCommentTarget] = useState<CommentTarget | null>(null);
  useReviewCommentPull();
  useEffect(() => {
    setCommentDialogHandler(setCommentTarget);
    void useCommentsStore.getState().load();
    return () => {
      setCommentDialogHandler(null);
      useCommentsStore.setState({ comments: [], loaded: false });
    };
  }, []);

  // Serve the OS menu and the command palette while the editor is up.
  useEffect(() => {
    setPanelCommandHandler("toggle-sidebar", toggleNavigator);
    setPanelCommandHandler("toggle-preview", togglePreview);
    setPanelCommandHandler("toggle-right", toggleProperties);
    setPanelCommandHandler("toggle-search", () => selectIssuesTool("search"));
    setPanelCommandHandler("toggle-issues", () => selectIssuesTool("issues"));
    setPanelCommandHandler("show-issues", showIssues);
    setPanelCommandHandler("toggle-log", () => selectIssuesTool("log"));
    setPanelCommandHandler("show-bibliography", () => {
      setNavigatorTab("bibliography");
      if (!navigatorOpen) navigatorRef.current?.expand();
    });
    setPanelCommandHandler("show-version-control", () => {
      if (!features.versionControl) return;
      setRightTab("version-control");
      if (!propertiesOpen) propertiesRef.current?.expand();
    });
    setPanelCommandHandler("show-online-snapshots", () => {
      if (!onlineSnapshots) return;
      setRightTab("online-snapshots");
      if (!propertiesOpen) propertiesRef.current?.expand();
    });
    setPanelCommandHandler("show-assistant", () => {
      setRightTab("assistant");
      const panel = propertiesRef.current;
      if (!propertiesOpen) panel?.expand();
      // A conversation needs more room than the other panels.
      if ((panel?.getSize().inPixels ?? 0) < 340) panel?.resize(360);
    });
    setPanelCommandHandler("hide-assistant", () => {
      if (shownRightTab === "assistant") propertiesRef.current?.collapse();
    });
    setPanelCommandHandler("show-citation-check", () => {
      setRightTab("citations");
      const panel = propertiesRef.current;
      if (!propertiesOpen) panel?.expand();
      if ((panel?.getSize().inPixels ?? 0) < 340) panel?.resize(360);
    });
    return () => {
      setPanelCommandHandler("toggle-sidebar", null);
      setPanelCommandHandler("toggle-preview", null);
      setPanelCommandHandler("toggle-right", null);
      setPanelCommandHandler("toggle-search", null);
      setPanelCommandHandler("toggle-issues", null);
      setPanelCommandHandler("show-issues", null);
      setPanelCommandHandler("toggle-log", null);
      setPanelCommandHandler("show-bibliography", null);
      setPanelCommandHandler("show-version-control", null);
      setPanelCommandHandler("show-online-snapshots", null);
      setPanelCommandHandler("show-assistant", null);
      setPanelCommandHandler("hide-assistant", null);
      setPanelCommandHandler("show-citation-check", null);
    };
  });

  // The Ask button shows whether the docked assistant is open.
  const dockShown = propertiesOpen && shownRightTab === "assistant";
  useEffect(() => {
    useAssistantStore.getState().setDockShown(dockShown);
  }, [dockShown]);

  // Mirror what the window shows in the View menu's checkmarks.
  useEffect(() => {
    setMenuCheckSource(() => ({
      face_visual: face === "visual",
      face_code: face === "code",
      toggle_sidebar: navigatorOpen,
      toggle_preview: previewVisible,
      toggle_right: propertiesOpen,
      issues: issuesOpen && issuesTool === "issues",
      log: issuesOpen && issuesTool === "log",
    }));
    syncMenuChecks();
  });
  useEffect(
    () => () => {
      setMenuCheckSource(null);
      syncMenuChecks();
    },
    [],
  );

  return (
    <ReferencesProvider>
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex min-h-0 flex-1">
          <LeftRail
            navigatorTab={navigatorTab}
            navigatorOpen={navigatorOpen}
            onSelectNavigatorTab={selectNavigatorTab}
            issuesTool={issuesTool}
            issuesOpen={issuesOpen}
            onSelectIssuesTool={selectIssuesTool}
          />
          <div className="flex min-w-0 flex-1 flex-col p-2">
            <Group
              orientation="vertical"
              className="flex min-h-0 flex-1"
              defaultLayout={pickLayout(panelLayout, ROW_PANEL_IDS)}
              onLayoutChanged={(layout) => persistPanelLayout(layout)}
            >
              <Panel id="columns" defaultSize="80%" minSize="25%">
                <Group
                  orientation="horizontal"
                  className="flex h-full"
                  defaultLayout={pickLayout(panelLayout, COLUMN_PANEL_IDS)}
                  onLayoutChanged={(layout) => persistPanelLayout(layout)}
                >
                  <Panel
                    id="navigator"
                    defaultSize="17%"
                    minSize="200px"
                    collapsible
                    collapsedSize="0px"
                    panelRef={navigatorRef}
                    onResize={(size) => setNavigatorOpen(size.inPixels > 60)}
                  >
                    <div className={cn(CARD, "flex")}>
                      <Sidebar activeTab={navigatorTab} />
                    </div>
                  </Panel>
                  {navigatorOpen && <Separator className={HANDLE_X} />}
                  <Panel id="editor" defaultSize="42%" minSize="25%">
                    <div
                      // The editors read the project's read-only state when they mount.
                      key={projectPath ?? ""}
                      className="relative flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm"
                    >
                      {readOnly && (
                        <p className="border-b bg-muted px-3 py-1.5 text-xs text-muted-foreground">
                          {readOnly}
                        </p>
                      )}
                      <TabsBar />
                      <IncludeBreadcrumbs />
                      {!activeFileIsBib && !texVisual && !readOnly && <EditorToolbar />}
                      <div className="min-h-0 flex-1">
                        {activeFileIsBib ? (
                          <BibFileEditor />
                        ) : (
                          <div className="flex h-full flex-col">
                            {/* The CodeMirror view stays mounted across the
                              Visual/Code toggle so undo history survives. */}
                            <div
                              className={cn("min-h-0 flex-1", texVisual && "hidden")}
                            >
                              <LatexEditor visible={!texVisual} />
                            </div>
                            {texVisual && <VisualTexEditor />}
                          </div>
                        )}
                      </div>
                      <DraftBanner />
                      <AssistantFloatingLayer />
                    </div>
                  </Panel>
                  {previewVisible && (
                    <>
                      <Separator className={HANDLE_X} />
                      <Panel id="preview" defaultSize="28%" minSize="15%">
                        <div className={CARD}>
                          <PreviewPane />
                        </div>
                      </Panel>
                    </>
                  )}
                  {propertiesOpen && <Separator className={HANDLE_X} />}
                  <Panel
                    id="properties"
                    defaultSize="13%"
                    minSize="200px"
                    collapsible
                    collapsedSize="0px"
                    panelRef={propertiesRef}
                    onResize={(size) => {
                      const open = size.inPixels > 60;
                      setPropertiesOpen(open);
                      moveTaskTray(open ? size.inPixels : 0);
                    }}
                  >
                    <div className={cn(CARD, "flex")}>
                      {propertiesOpen && (
                        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
                          {shownRightTab === "online-snapshots" && onlineSnapshots ? (
                            <OnlineSnapshotsPanel label={onlineSnapshots} />
                          ) : shownRightTab === "comments" ? (
                            <CommentsPanel />
                          ) : shownRightTab === "suggestions" ? (
                            <SuggestionsPanel />
                          ) : shownRightTab === "assistant" ? (
                            <AssistantDock />
                          ) : shownRightTab === "citations" ? (
                            <CitationCheckDock />
                          ) : shownRightTab === "properties" ? (
                            <PropertiesPanel />
                          ) : shownRightTab === "history" &&
                            versionControl === "git" ? (
                            <HistoryPanel />
                          ) : versionControl === "git" ? (
                            <GitPanel />
                          ) : (
                            <SnapshotsPanel />
                          )}
                        </div>
                      )}
                    </div>
                  </Panel>
                </Group>
              </Panel>
              {issuesOpen && <Separator className={HANDLE_Y} />}
              <Panel
                id="issues"
                defaultSize="20%"
                minSize="96px"
                collapsible
                collapsedSize="0px"
                panelRef={issuesRef}
                onResize={(size) => setIssuesOpen(size.inPixels > 40)}
              >
                {issuesTool === "search" ? (
                  <SearchPanel onToggle={toggleIssues} />
                ) : (
                  <IssuesPanel tool={issuesTool} onToggle={toggleIssues} />
                )}
              </Panel>
            </Group>
          </div>
          <RightRail
            tabs={rightTabs}
            activeTab={shownRightTab}
            panelOpen={propertiesOpen}
            onSelect={selectRightTab}
          />
        </div>
        <StatusBar />
        <CommentDialog target={commentTarget} onClose={() => setCommentTarget(null)} />
        <AssistantMenuLayer />
      </div>
    </ReferencesProvider>
  );
}
