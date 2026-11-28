import { errorText } from "@/lib/error-text";
import { useEffect, useState, type ReactNode } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  BookOpen,
  Check,
  FolderOpen,
  GitBranch,
  Monitor,
  Moon,
  Package,
  Palette,
  PencilLine,
  Search,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  Sun,
  RefreshCw,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountSettingsSection } from "@/components/AccountSettingsSection";
import { AiSettingsSection } from "@/components/AiSettingsSection";
import { CompileSettingsSection } from "@/components/CompileSettingsSection";
import { GitAccountsSection } from "@/components/GitAccountsSection";
import { GrammarSettingsSection } from "@/components/GrammarSettingsSection";
import { LanguageSelect } from "@/components/LanguageSelect";
import { SettingsRow } from "@/components/SettingsRow";
import { SourcesSettingsCard } from "@/components/SourcesSettings";
import { TexStatusSection } from "@/components/TexStatus";
import { UpdatesSettingsSection } from "@/components/UpdatesSettingsSection";
import { updater } from "@/lib/updates";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ToggleButton } from "@/components/ui/toggle-button";
import { ToggleButtonGroup } from "@/components/ui/toggle-button-group";
import {
  DOWNLOADABLE_LANGUAGES,
  installSpellcheckLanguage,
  listSpellcheckLanguages,
  setProjectsRoot,
  spellcheckLanguageUrl,
} from "@/lib/tauri";
import type { ThemePreference } from "@/lib/theme";
import { EDITOR_FONTS } from "@/lib/editor-fonts";
import { SYNTAX_THEMES } from "@/lib/editor-themes";
import { fuzzyMatch } from "@/lib/fuzzy";
import {
  initialsOf,
  readAssistantSource,
  resolveVersionControl,
  useSettingsStore,
} from "@/store/settings";
import { features, isWeb } from "@/lib/target";
import { setBindersOn, useBinderChoice } from "@/lib/binders";
import { useAccountStore } from "@/store/account";
import { reportsBuiltIn } from "@/lib/monitoring";
import { languageCodes } from "@/lib/languages";
import { cn } from "cn";
import { t } from "@scholarkit/i18n";

const THEMES: { id: ThemePreference; label: string; icon: typeof Sun }[] = [
  { id: "light", label: t("Light"), icon: Sun },
  { id: "dark", label: t("Dark"), icon: Moon },
  { id: "system", label: t("System"), icon: Monitor },
];
const FONT_SIZES = [12, 14, 16, 18];

const ENGLISH_VARIANTS = [
  { id: "en-US", name: t("American") },
  { id: "en-GB", name: t("British") },
  { id: "en-AU", name: t("Australian") },
  { id: "en-CA", name: t("Canadian") },
  { id: "en-IN", name: t("Indian") },
];

const LANGUAGE_NAMES: Record<string, string> = {
  en: t("English"),
  de: t("German"),
  fr: t("French"),
  es: t("Spanish"),
  it: t("Italian"),
  nl: t("Dutch"),
};

/** One settings row: label and description on the left, the control in
 *  a fixed-width column on the right so controls line up down a page. */
interface RowDef {
  id: string;
  label: string;
  description?: string;
  /** Extra words for the settings search. */
  keywords?: string;
  control: ReactNode;
  /** Optional content under the row (e.g. the chosen folder path). */
  after?: ReactNode;
  /** Left out of this build (a desktop feature in the browser). */
  hidden?: boolean;
}

/** A titled card of rows, or of a custom body (the TeX status list).
 *  Rows of a custom-body card only feed the search. */
interface CardDef {
  title: string;
  rows: RowDef[];
  content?: ReactNode;
  /** The content draws its own card(s): no frame or title. */
  bare?: boolean;
  hidden?: boolean;
}

/** A page in the left menu: its icon, a one-line intro, and cards. */
interface SectionDef {
  id: string;
  label: string;
  intro: string;
  icon: typeof Palette;
  cards: CardDef[];
  hidden?: boolean;
}

function RowView({ row }: { row: RowDef }) {
  return (
    <SettingsRow label={row.label} description={row.description} control={row.control}>
      {row.after}
    </SettingsRow>
  );
}

function CardView({ card }: { card: CardDef }) {
  if (card.bare && card.content !== undefined) return <>{card.content}</>;
  return (
    <section className="rounded-xl border bg-card px-4 py-3 shadow-xs">
      <p className="mb-2 text-sm font-medium">{card.title}</p>
      {card.content !== undefined ? (
        card.content
      ) : (
        <div className="divide-y divide-border">
          {card.rows.map((row) => (
            <RowView key={row.id} row={row} />
          ))}
        </div>
      )}
    </section>
  );
}

/** A theme choice drawn as a small window preview. */
function ThemeTile({
  id,
  label,
  icon: Icon,
  active,
  onSelect,
}: {
  id: ThemePreference;
  label: string;
  icon: typeof Sun;
  active: boolean;
  onSelect: () => void;
}) {
  const dark = id === "dark";
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "flex w-28 flex-col gap-1.5 rounded-lg p-1 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
        active ? "ring-2 ring-tint" : "hover:bg-accent",
      )}
      onClick={onSelect}
    >
      <div
        className={cn(
          "relative h-16 w-full overflow-hidden rounded-md border",
          id === "light" && "bg-white",
          dark && "bg-mauve-900",
          id === "system" && "bg-[linear-gradient(135deg,white_50%,#171717_50%)]",
        )}
      >
        <div
          className={cn(
            "absolute top-2 left-2 h-2 w-10 rounded-sm",
            dark ? "bg-mauve-600" : "bg-mauve-300",
          )}
        />
        <div
          className={cn(
            "absolute top-6 left-2 h-1.5 w-16 rounded-sm",
            dark ? "bg-mauve-700" : "bg-mauve-200",
          )}
        />
        <div
          className={cn(
            "absolute top-9 left-2 h-1.5 w-12 rounded-sm",
            dark ? "bg-mauve-700" : "bg-mauve-200",
          )}
        />
        {active && (
          <span className="absolute right-1.5 bottom-1.5 flex size-4 items-center justify-center rounded-full bg-tint text-white">
            <Check className="size-2.5" />
          </span>
        )}
      </div>
      <span className="flex items-center gap-1 px-1 text-xs font-medium">
        <Icon className="size-3 text-muted-foreground" />
        {label}
      </span>
    </button>
  );
}

export function SettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [section, setSection] = useState<string>("general");
  const [query, setQuery] = useState("");
  const requestedSection = useSettingsStore((s) => s.settingsSection);
  const clearSettingsSection = useSettingsStore((s) => s.clearSettingsSection);

  const bindersOn = useBinderChoice();
  const account = useAccountStore((s) => s.status);
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const fontSize = useSettingsStore((s) => s.fontSize);
  const setFontSize = useSettingsStore((s) => s.setFontSize);
  const editorFont = useSettingsStore((s) => s.editorFont);
  const setEditorFont = useSettingsStore((s) => s.setEditorFont);
  const syntaxTheme = useSettingsStore((s) => s.syntaxTheme);
  const setSyntaxTheme = useSettingsStore((s) => s.setSyntaxTheme);
  const spellcheckEnabled = useSettingsStore((s) => s.spellcheckEnabled);
  const setSpellcheck = useSettingsStore((s) => s.setSpellcheck);
  const spellcheckLanguage = useSettingsStore((s) => s.spellcheckLanguage);
  const setSpellcheckLanguage = useSettingsStore((s) => s.setSpellcheckLanguage);
  const supsubBraces = useSettingsStore((s) => s.supsubBraces);
  const setSupsubBraces = useSettingsStore((s) => s.setSupsubBraces);
  const convertDoubleDollar = useSettingsStore((s) => s.convertDoubleDollar);
  const setConvertDoubleDollar = useSettingsStore((s) => s.setConvertDoubleDollar);
  const formatOnSave = useSettingsStore((s) => s.formatOnSave);
  const mathPreviewEngine = useSettingsStore((s) => s.mathPreviewEngine);
  const caretStyle = useSettingsStore((s) => s.caretStyle);
  const setCaretStyle = useSettingsStore((s) => s.setCaretStyle);
  const caretColor = useSettingsStore((s) => s.caretColor);
  const setCaretColor = useSettingsStore((s) => s.setCaretColor);
  const caretCustomColor = useSettingsStore((s) => s.caretCustomColor);
  const setCaretCustomColor = useSettingsStore((s) => s.setCaretCustomColor);
  const setFormatOnSave = useSettingsStore((s) => s.setFormatOnSave);
  const setMathPreviewEngine = useSettingsStore((s) => s.setMathPreviewEngine);
  const reopenLastProject = useSettingsStore((s) => s.reopenLastProject);
  const setReopenLastProject = useSettingsStore((s) => s.setReopenLastProject);
  const autoIncludeNewFiles = useSettingsStore((s) => s.autoIncludeNewFiles);
  const grammar = useSettingsStore((s) => s.grammar);
  const setGrammar = useSettingsStore((s) => s.setGrammar);
  const assistantSource = useSettingsStore((s) =>
    readAssistantSource(s.assistantSource, s.ai),
  );
  const setAssistantSource = useSettingsStore((s) => s.setAssistantSource);
  const assistantLayout = useSettingsStore((s) => s.assistantLayout);
  const setAssistantLayout = useSettingsStore((s) => s.setAssistantLayout);
  const errorReports = useSettingsStore((s) => s.errorReports);
  const setErrorReports = useSettingsStore((s) => s.setErrorReports);
  const setAutoIncludeNewFiles = useSettingsStore((s) => s.setAutoIncludeNewFiles);
  const authorName = useSettingsStore((s) => s.authorName);
  const authorInitials = useSettingsStore((s) => s.authorInitials);
  const setAuthor = useSettingsStore((s) => s.setAuthor);
  const versionControl = useSettingsStore((s) => resolveVersionControl(s));
  const setVersionControl = useSettingsStore((s) => s.setVersionControl);
  const gitAvailable = useSettingsStore((s) => s.gitAvailable);
  const projectsRoot = useSettingsStore((s) => s.projectsRoot);
  const setRoot = useSettingsStore((s) => s.setProjectsRoot);

  const [downloaded, setDownloaded] = useState<string[]>(["en"]);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [langError, setLangError] = useState<string | null>(null);
  const [rootError, setRootError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void listSpellcheckLanguages()
      .then(setDownloaded)
      .catch(() => setDownloaded(["en"]));
  }, [open]);

  async function downloadLanguage(lang: string) {
    setLangError(null);
    setDownloading(lang);
    try {
      const response = await fetch(spellcheckLanguageUrl(lang)).catch(() => {
        throw new Error(
          t("Could not download the dictionary. Check your internet connection."),
        );
      });
      if (!response.ok) {
        throw new Error(
          t(
            "The dictionary could not be downloaded ({status}). Try again in a moment.",
            { status: response.status },
          ),
        );
      }
      const content = await response.text();
      await installSpellcheckLanguage(lang, content);
      setDownloaded((prev) => (prev.includes(lang) ? prev : [...prev, lang]));
      // Installing switched to it: the select and the editors follow.
      useSettingsStore.setState({ spellcheckLanguage: lang });
    } catch (e) {
      setLangError(errorText(e));
    } finally {
      setDownloading(null);
    }
  }

  async function pickRoot() {
    setRootError(null);
    const dir = await openDialog({ directory: true, multiple: false });
    if (typeof dir === "string" && dir) {
      try {
        await setProjectsRoot(dir);
        setRoot(dir);
      } catch (e) {
        setRootError(errorText(e));
      }
    }
  }

  const allSections: SectionDef[] = [
    {
      id: "general",
      label: t("General"),
      icon: SlidersHorizontal,
      intro: features.localFiles
        ? t(
            "Startup, where projects live, your name on suggestions and version control.",
          )
        : t("Startup and your name on suggestions."),
      cards: [
        {
          title: t("Language"),
          // Shown once Polemic ships a language besides English.
          hidden: languageCodes.length < 2,
          rows: [
            {
              id: "interface-language",
              label: t("Interface language"),
              description: t(
                "Menus, buttons and messages. Your documents and grammar checking keep their own language. Polemic reloads to switch.",
              ),
              keywords: t("language translation interface locale english"),
              control: <LanguageSelect />,
            },
          ],
        },
        {
          title: t("Projects"),
          rows: [
            {
              id: "reopen",
              label: t("Reopen the last project"),
              description: t("On launch, open the project you worked on last."),
              keywords: t("startup launch restore"),
              control: (
                <Switch
                  checked={reopenLastProject}
                  onCheckedChange={(v) => void setReopenLastProject(v)}
                />
              ),
            },
            {
              id: "projects-root",
              hidden: !features.localFiles,
              label: t("Projects folder"),
              description: t(
                "New projects are created here. Existing projects stay where they are.",
              ),
              keywords: t("directory location storage disk"),
              control: (
                <Button variant="outline" size="sm" onClick={() => void pickRoot()}>
                  <FolderOpen />
                  {t("Choose…")}
                </Button>
              ),
              after: (
                <>
                  <p className="mt-2 truncate rounded-md border bg-muted px-2 py-1 font-mono text-2xs text-muted-foreground">
                    {projectsRoot ?? t("Default location")}
                  </p>
                  {rootError && (
                    <p className="mt-1 text-xs text-destructive">{rootError}</p>
                  )}
                </>
              ),
            },
            {
              id: "auto-include",
              label: t("Add new files to the main document"),
              description: t(
                "A .tex file created in the Files panel is included with \\input{} right away.",
              ),
              keywords: t("input import document order include automatically"),
              control: (
                <Switch
                  checked={autoIncludeNewFiles}
                  onCheckedChange={(v) => void setAutoIncludeNewFiles(v)}
                />
              ),
            },
          ],
        },
        {
          title: t("Track changes"),
          rows: [
            {
              id: "author-name",
              label: t("Your name"),
              description: t("Shown on your suggestions in Suggest mode."),
              keywords: t("author track changes suggestions review name"),
              control: (
                <Input
                  key={`name:${authorName}`}
                  className="h-8 w-44 text-xs"
                  placeholder={t("Name")}
                  aria-label={t("Your name")}
                  defaultValue={authorName}
                  onBlur={(e) => {
                    if (e.target.value.trim() !== authorName) {
                      void setAuthor({ name: e.target.value });
                    }
                  }}
                />
              ),
            },
            {
              id: "author-initials",
              label: t("Your initials"),
              description: t(
                "The id on your suggestions in the source. Empty uses the initials of your name.",
              ),
              keywords: t("author track changes suggestions initials id"),
              control: (
                <Input
                  key={`initials:${authorInitials}`}
                  className="h-8 w-20 text-xs"
                  placeholder={initialsOf(authorName) || "LG"}
                  aria-label={t("Your initials")}
                  defaultValue={authorInitials}
                  onBlur={(e) => {
                    if (e.target.value !== authorInitials) {
                      void setAuthor({ initials: e.target.value });
                    }
                  }}
                />
              ),
            },
          ],
        },
        {
          title: t("Version control"),
          hidden: !features.versionControl,
          rows: [
            {
              id: "version-control",
              label: t("Track changes with"),
              description: gitAvailable
                ? t("Git when it is installed, snapshots otherwise.")
                : t("Git is not installed, so snapshots are used."),
              keywords: t("git snapshots backup history version control"),
              control: (
                <ToggleButtonGroup
                  type="single"
                  value={versionControl}
                  onValueChange={(value) => {
                    if (value === "git" || value === "snapshots") {
                      void setVersionControl(value);
                    }
                  }}
                >
                  <ToggleButton
                    value="git"
                    size="sm"
                    disabled={!gitAvailable}
                    title={gitAvailable ? undefined : t("Git is not installed")}
                  >
                    {t("Git")}
                  </ToggleButton>
                  <ToggleButton value="snapshots" size="sm">
                    {t("Snapshots")}
                  </ToggleButton>
                </ToggleButtonGroup>
              ),
            },
          ],
        },
        {
          title: t("Error reports"),
          // The browser always reports; a build without reports has nothing to turn off.
          hidden: isWeb || !reportsBuiltIn,
          rows: [
            {
              id: "error-reports",
              label: t("Send error reports"),
              description: t(
                "When something goes wrong, Polemic sends what failed and where in its code, so we can fix it. Never your text, file names or email address.",
              ),
              keywords: t("error crash reports privacy diagnostics"),
              control: (
                <Switch
                  checked={errorReports}
                  onCheckedChange={(v) => void setErrorReports(v)}
                />
              ),
            },
          ],
        },
      ],
    },
    {
      id: "account",
      hidden: !features.desktopAccount,
      label: t("Account"),
      icon: UserRound,
      intro: t("Sign in to a Scholarkit server. Local features never need an account."),
      cards: [
        {
          title: t("Scholarkit account"),
          rows: [
            {
              id: "account",
              label: t("Scholarkit account"),
              description: t(
                "Sign in for the online services. Local features never need an account.",
              ),
              keywords: t(
                "sign in sign out login logout sign up create account avatar photo account plan free plus pro usage storage compile time server custom server self-hosted privacy data export download delete gdpr",
              ),
              control: null,
            },
          ],
          content: <AccountSettingsSection />,
          bare: true,
        },
      ],
    },
    {
      id: "git",
      hidden: !features.versionControl,
      label: t("Git"),
      icon: GitBranch,
      intro: t(
        "Accounts for private remotes over HTTPS. SSH remotes use your keys and agent and need nothing here.",
      ),
      cards: [
        {
          title: t("Git accounts"),
          rows: [
            {
              id: "git-accounts",
              label: t("Git accounts"),
              description: t(
                "A token per host: GitHub, GitLab, Gitea, Overleaf's git bridge or your own server.",
              ),
              keywords: t(
                "git remote token github gitlab gitea overleaf push pull clone credentials https",
              ),
              control: null,
            },
          ],
          content: <GitAccountsSection />,
        },
      ],
    },
    {
      id: "appearance",
      label: t("Appearance"),
      icon: Palette,
      intro: t("Theme, editor font and the text cursor."),
      cards: [
        {
          title: t("Theme"),
          rows: [
            {
              id: "theme",
              label: t("Mode"),
              description: t(
                "System follows the light or dark setting of your computer.",
              ),
              keywords: t("light dark mode appearance theme"),
              control: null,
              after: (
                <div className="mt-2 flex gap-2">
                  {THEMES.map((option) => (
                    <ThemeTile
                      key={option.id}
                      id={option.id}
                      label={option.label}
                      icon={option.icon}
                      active={theme === option.id}
                      onSelect={() => void setTheme(option.id)}
                    />
                  ))}
                </div>
              ),
            },
          ],
        },
        {
          title: t("Editor font"),
          rows: [
            {
              id: "editor-font",
              label: t("Font"),
              description: t(
                "Bundled with the app, so the editor looks the same everywhere.",
              ),
              keywords: t("mono monospace typeface code editor font"),
              control: (
                <Select
                  value={editorFont}
                  onValueChange={(value) => {
                    if (value) void setEditorFont(value);
                  }}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EDITOR_FONTS.map((font) => (
                      <SelectItem key={font.id} value={font.id}>
                        {font.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ),
            },
            {
              id: "font-size",
              label: t("Size"),
              keywords: t("text size scale editor font size"),
              control: (
                <Select
                  value={String(fontSize)}
                  onValueChange={(value) => {
                    if (value) void setFontSize(Number(value));
                  }}
                >
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FONT_SIZES.map((size) => (
                      <SelectItem key={size} value={String(size)}>
                        {t("{size} px", { size })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ),
            },
            {
              id: "syntax-theme",
              label: t("Syntax colors"),
              description: t("Each scheme has a light and a dark variant."),
              keywords: t("highlighting colors code syntax theme"),
              control: (
                <Select
                  value={syntaxTheme}
                  onValueChange={(value) => {
                    if (value) void setSyntaxTheme(value);
                  }}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SYNTAX_THEMES.map((syntax) => (
                      <SelectItem key={syntax.id} value={syntax.id}>
                        {syntax.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ),
            },
          ],
        },
        {
          title: t("Text cursor"),
          rows: [
            {
              id: "cursor-style",
              label: t("Shape"),
              description: t("A thin line, or a translucent block over the character."),
              keywords: t("caret text cursor block line style"),
              control: (
                <ToggleButtonGroup
                  type="single"
                  value={caretStyle}
                  onValueChange={(value) => {
                    if (value === "line" || value === "block") {
                      void setCaretStyle(value);
                    }
                  }}
                >
                  <ToggleButton value="line" size="sm">
                    {t("Line")}
                  </ToggleButton>
                  <ToggleButton value="block" size="sm">
                    {t("Block")}
                  </ToggleButton>
                </ToggleButtonGroup>
              ),
            },
            {
              id: "cursor-color",
              label: t("Color"),
              description: t("Theme follows light and dark; custom keeps one color."),
              keywords: t("caret text cursor colour color"),
              control: (
                <div className="flex items-center gap-1.5">
                  {caretColor === "custom" && (
                    <input
                      type="color"
                      title={t("Custom cursor color")}
                      className="h-7 w-8 cursor-pointer rounded-md border bg-transparent p-0.5"
                      value={caretCustomColor}
                      onChange={(e) => void setCaretCustomColor(e.target.value)}
                    />
                  )}
                  <ToggleButtonGroup
                    type="single"
                    value={caretColor}
                    onValueChange={(value) => {
                      if (value === "primary" || value === "custom") {
                        void setCaretColor(value);
                      }
                    }}
                  >
                    <ToggleButton value="primary" size="sm">
                      {t("Theme")}
                    </ToggleButton>
                    <ToggleButton value="custom" size="sm">
                      {t("Custom")}
                    </ToggleButton>
                  </ToggleButtonGroup>
                </div>
              ),
            },
          ],
        },
      ],
    },
    {
      id: "editor",
      label: t("Editor"),
      icon: PencilLine,
      intro: t("How the code editor behaves while you type and save."),
      cards: [
        {
          title: t("Typing"),
          rows: [
            {
              id: "supsub",
              label: t("Braces after ^ and _"),
              description: t("Typing ^ or _ inserts {} with the cursor inside."),
              keywords: t("superscript subscript exponent auto braces math input"),
              control: (
                <Switch
                  checked={supsubBraces}
                  onCheckedChange={(v) => void setSupsubBraces(v)}
                />
              ),
            },
            {
              id: "double-dollar",
              label: t("Turn $$ into \\[ \\]"),
              description: t("The second $ of a pair becomes display-math brackets."),
              keywords: t("display math delimiters brackets convert dollar"),
              control: (
                <Switch
                  checked={convertDoubleDollar}
                  onCheckedChange={(v) => void setConvertDoubleDollar(v)}
                />
              ),
            },
            {
              id: "math-preview",
              label: t("Math preview on hover"),
              description: t("A card above a formula shows how it renders."),
              keywords: t("hover math render preview katex"),
              control: (
                <Switch
                  checked={mathPreviewEngine === "katex"}
                  onCheckedChange={(v) =>
                    void setMathPreviewEngine(v ? "katex" : "off")
                  }
                />
              ),
            },
          ],
        },
        {
          title: t("Saving"),
          rows: [
            {
              id: "format-on-save",
              label: t("Format on save"),
              description: t(
                "Indent environments and tidy whitespace in .tex files. Shift+Alt+F formats now.",
              ),
              keywords: t("indent whitespace pretty print format"),
              control: (
                <Switch
                  checked={formatOnSave}
                  onCheckedChange={(v) => void setFormatOnSave(v)}
                />
              ),
            },
          ],
        },
      ],
    },
    {
      id: "writing",
      label: t("Writing"),
      icon: SpellCheck,
      intro: t("Spelling and grammar checks, in both the code and the visual editor."),
      cards: [
        {
          title: t("Spelling"),
          rows: [
            {
              id: "spellcheck",
              label: t("Check spelling"),
              description: t(
                "Right-click a marked word for corrections, or to add it to your dictionary.",
              ),
              keywords: t("dictionary words typo underline spellcheck"),
              control: (
                <Switch
                  checked={spellcheckEnabled}
                  onCheckedChange={(v) => void setSpellcheck(v)}
                />
              ),
            },
            {
              id: "spellcheck-language",
              label: t("Language"),
              description: t(
                "A language that is not installed yet is downloaded (10–20 MB).",
              ),
              keywords: t(
                "dictionary wordlist download german french spanish spellcheck language",
              ),
              control: (
                <Select
                  value={spellcheckLanguage}
                  onValueChange={(lang) => {
                    if (downloaded.includes(lang)) {
                      void setSpellcheckLanguage(lang);
                    } else {
                      void downloadLanguage(lang);
                    }
                  }}
                >
                  <SelectTrigger
                    className="w-36"
                    disabled={downloading !== null}
                    title={downloading !== null ? t("Downloading…") : undefined}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      ["en", ...DOWNLOADABLE_LANGUAGES.map((l) => l.id)] as string[]
                    ).map((lang) => (
                      <SelectItem key={lang} value={lang}>
                        {LANGUAGE_NAMES[lang] ?? lang}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ),
              after: langError && (
                <p className="mt-1 text-xs text-destructive">{langError}</p>
              ),
            },
          ],
        },
        {
          title: t("Grammar and style"),
          rows: [
            {
              id: "grammar",
              label: t("Check grammar and style"),
              description: t(
                "Marks issues in blue; right-click for the fix or to turn a rule off.",
              ),
              keywords: t("grammar style languagetool harper check sentence"),
              control: (
                <Switch
                  checked={grammar.enabled !== false}
                  onCheckedChange={(v) => void setGrammar({ ...grammar, enabled: v })}
                />
              ),
            },
            {
              id: "english-variant",
              label: t("English variant"),
              description: t("The spelling conventions the grammar check expects."),
              keywords: t("british american australian canadian indian dialect"),
              control: (
                <Select
                  value={grammar.englishVariant ?? "en-US"}
                  onValueChange={(v) =>
                    void setGrammar({ ...grammar, englishVariant: v })
                  }
                >
                  <SelectTrigger className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ENGLISH_VARIANTS.map((variant) => (
                      <SelectItem key={variant.id} value={variant.id}>
                        {variant.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ),
            },
          ],
        },
        {
          title: features.grammarChoice ? t("Checker and rules") : t("Rules"),
          rows: [
            {
              id: "grammar-checker",
              label: features.grammarChoice ? t("Checker and rules") : t("Rules"),
              description: features.grammarChoice
                ? t(
                    "Built in, offline and English only. Polemic or a LanguageTool server check every language.",
                  )
                : t("Polemic checks every language, on every plan."),
              keywords: t(
                "languagetool polemic server rules disable passive voice checker",
              ),
              control: null,
            },
          ],
          content: <GrammarSettingsSection />,
        },
      ],
    },
    {
      id: "tex",
      hidden: !features.localTex,
      label: t("Compile"),
      icon: Package,
      intro: t(
        "Where documents compile, and the TeX tools Polemic found on this computer.",
      ),
      cards: [
        {
          title: t("Where to compile"),
          rows: [
            {
              id: "compile-provider",
              label: t("Where to compile"),
              description: t(
                "On this computer with your TeX distribution, or with Polemic without installing TeX.",
              ),
              keywords: t("cloud server polemic compile remote online tex live"),
              control: null,
            },
          ],
          content: <CompileSettingsSection />,
        },
        {
          title: t("TeX distribution"),
          rows: [
            {
              id: "tex-status",
              label: t("TeX distribution"),
              description: t(
                "pdflatex, xelatex, lualatex and latexmk on this computer.",
              ),
              keywords: t("tex live miktex latexmk pdflatex xelatex lualatex compile"),
              control: null,
            },
          ],
          content: <TexStatusSection />,
        },
      ],
    },
    {
      id: "bibliography",
      label: t("Bibliography"),
      icon: BookOpen,
      intro: t("Where citations come from when you add one."),
      cards: [
        {
          title: t("Binder"),
          rows: [
            {
              id: "binders",
              label: t("Your binders"),
              description:
                isWeb || account?.signedIn
                  ? t(
                      "“Add from Sources…” also searches the binders in your Scholarkit account, and those shared with you.",
                    )
                  : t("Sign in to your Scholarkit account to cite from your binders."),
              keywords: t("binder binders account shared items cite"),
              control: (
                <Switch
                  checked={bindersOn.on}
                  onCheckedChange={(v) => setBindersOn(v)}
                />
              ),
            },
          ],
        },
        {
          title: t("Sources"),
          rows: [
            {
              id: "sources",
              label: t("Sources"),
              description: t(
                "The .bib files and Zotero libraries that “Add from Sources…” searches.",
              ),
              keywords: t("zotero bibtex bib references citations sources"),
              control: null,
            },
          ],
          content: <SourcesSettingsCard />,
        },
      ],
    },
    {
      id: "ai",
      label: t("Assistant"),
      icon: Sparkles,
      intro: features.ownAiProvider
        ? t(
            "Help with LaTeX errors, packages, tables and your writing. It answers on our model with Plus and Pro, or on your own provider or a model on this computer.",
          )
        : t(
            "Help with LaTeX errors, packages, tables and your writing, on our model with Plus and Pro.",
          ),
      cards: [
        {
          title: t("Answers"),
          rows: [
            {
              id: "ai-source",
              hidden: !features.ownAiProvider,
              label: t("Answers from"),
              description: t(
                "Our model comes with Plus and Pro and isn't trained on what you send. Your own provider works on every plan.",
              ),
              keywords: t(
                "ai model scholarkit mistral plus pro own key provider local",
              ),
              control: (
                <Select
                  value={assistantSource}
                  onValueChange={(v) =>
                    void setAssistantSource(v === "own" ? "own" : "scholarkit")
                  }
                >
                  <SelectTrigger className="w-44" aria-label={t("Answers from")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="scholarkit">{"Scholarkit AI"}</SelectItem>
                    <SelectItem value="own">{t("Your own provider")}</SelectItem>
                  </SelectContent>
                </Select>
              ),
            },
            {
              id: "ai-layout",
              label: t("Layout"),
              description: t(
                "Floating over the editor, or docked in the side panel with the whole conversation.",
              ),
              keywords: t("assistant floating bar docked side panel layout"),
              control: (
                <Select
                  value={assistantLayout}
                  onValueChange={(v) =>
                    void setAssistantLayout(v === "docked" ? "docked" : "floating")
                  }
                >
                  <SelectTrigger className="w-44" aria-label={t("Layout")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="floating">{t("Floating")}</SelectItem>
                    <SelectItem value="docked">{t("Docked")}</SelectItem>
                  </SelectContent>
                </Select>
              ),
            },
          ],
        },
        {
          title: t("Provider and model"),
          hidden: !features.ownAiProvider,
          rows: [
            {
              id: "ai-provider",
              label: t("Provider"),
              keywords: t(
                "ai llm assistant provider mistral openai anthropic claude ollama lm studio local custom endpoint base url api key model",
              ),
              control: null,
            },
          ],
          content: <AiSettingsSection />,
        },
      ],
    },
    {
      id: "updates",
      hidden: !updater,
      label: "Updates",
      icon: RefreshCw,
      intro: "New versions of Polemic, and when it looks for them.",
      cards: [
        {
          title: "Updates",
          rows: [
            {
              id: "updates-auto",
              label: "Check for updates automatically",
              keywords: "update upgrade new version release download install restart",
              control: null,
            },
            {
              id: "updates-version",
              label: "Version",
              keywords: "version about check now latest",
              control: null,
            },
          ],
          content: updater ? <UpdatesSettingsSection updater={updater} /> : null,
          bare: true,
        },
      ],
    },
  ];
  const sections = allSections
    .filter((s) => !s.hidden)
    .map((s) => ({
      ...s,
      cards: s.cards
        .filter((card) => !card.hidden)
        .map((card) => ({ ...card, rows: card.rows.filter((row) => !row.hidden) })),
    }));

  // A targeted open (e.g. the Sources… menu item) lands on its section
  // until the user navigates.
  const activeSection =
    sections.find((s) => s.id === requestedSection) ??
    sections.find((s) => s.id === section) ??
    sections[0];

  // The search matches rows across every section (label, description,
  // and keywords) and groups the hits by section.
  const trimmed = query.trim();
  const results =
    trimmed.length === 0
      ? []
      : sections
          .flatMap((s) =>
            s.cards.flatMap((card) =>
              card.rows.map((row) => {
                const match = fuzzyMatch(
                  trimmed,
                  `${s.label} ${row.label} ${row.description ?? ""} ${row.keywords ?? ""}`,
                );
                return match ? { section: s, card, row, score: match.score } : null;
              }),
            ),
          )
          .filter((hit): hit is NonNullable<typeof hit> => hit !== null)
          .sort((a, b) => b.score - a.score);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[600px] max-h-[90vh] w-full max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="px-5 pt-4 pb-3">
          <DialogTitle>{t("Settings")}</DialogTitle>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 grid-cols-[184px_1fr]">
          <nav className="flex min-h-0 flex-col border-r bg-muted/30 p-2">
            <div className="relative mb-2">
              <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-8 rounded-lg pl-8 text-xs"
                placeholder={t("Search settings")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setQuery("");
                }}
              />
            </div>
            <ScrollArea className="min-h-0 flex-1">
              {sections.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={cn(
                    "flex h-7 w-full items-center gap-2 rounded-md px-2 text-xs transition-colors",
                    activeSection.id === id && trimmed.length === 0
                      ? "bg-accent font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                  )}
                  onClick={() => {
                    setQuery("");
                    setSection(id);
                    if (requestedSection !== null) clearSettingsSection();
                  }}
                >
                  <Icon className="size-4" />
                  {label}
                </button>
              ))}
            </ScrollArea>
          </nav>
          <ScrollArea className="min-h-0 flex-1 bg-muted/20">
            <div className="p-5">
              {trimmed.length > 0 ? (
                results.length === 0 ? (
                  <p className="px-1 py-2 text-sm text-muted-foreground">
                    {t("No settings match “{trimmed}”.", { trimmed })}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {sections
                      .map((s) => ({
                        section: s,
                        hits: results.filter((hit) => hit.section.id === s.id),
                      }))
                      .filter(({ hits }) => hits.length > 0)
                      .map(({ section: s, hits }) => (
                        <CardView
                          key={s.id}
                          card={{ title: s.label, rows: hits.map((hit) => hit.row) }}
                        />
                      ))}
                  </div>
                )
              ) : (
                <>
                  <h2 className="text-base font-semibold">{activeSection.label}</h2>
                  <p className="mt-0.5 mb-4 text-xs text-muted-foreground">
                    {activeSection.intro}
                  </p>
                  <div className="space-y-3">
                    {activeSection.cards.map((card) => (
                      <CardView key={card.title} card={card} />
                    ))}
                  </div>
                </>
              )}
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  );
}
