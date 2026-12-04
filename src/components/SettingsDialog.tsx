import { errorText } from "@/lib/error-text";
import { useEffect, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  BookOpen,
  FolderOpen,
  GitBranch,
  Package,
  Palette,
  PencilLine,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  RefreshCw,
  UserRound,
} from "lucide-react";
import {
  Segmented,
  Settings,
  Switch,
  ThemeTiles,
  type SectionDef,
} from "@scholarkit/settings";
import { Button } from "@/components/ui/button";
import { AccountSettingsSection } from "@/components/AccountSettingsSection";
import { AiSettingsSection } from "@/components/AiSettingsSection";
import { CompileSettingsSection } from "@/components/CompileSettingsSection";
import { GitAccountsSection } from "@/components/GitAccountsSection";
import { GrammarSettingsSection } from "@/components/GrammarSettingsSection";
import { LanguageSelect } from "@/components/LanguageSelect";
import { MemorySettingsSection } from "@/components/MemorySettingsSection";
import { PolemicMark } from "@/components/PolemicLogo";
import { SourcesSettingsCard } from "@/components/SourcesSettings";
import { TexStatusSection } from "@/components/TexStatus";
import { UpdatesSettingsSection } from "@/components/UpdatesSettingsSection";
import { updater } from "@/lib/updates";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DOWNLOADABLE_LANGUAGES,
  installSpellcheckLanguage,
  listSpellcheckLanguages,
  setProjectsRoot,
  spellcheckLanguageUrl,
} from "@/lib/tauri";
import { EDITOR_FONTS } from "@/lib/editor-fonts";
import { SYNTAX_THEMES } from "@/lib/editor-themes";
import {
  initialsOf,
  readAssistantSource,
  resolveVersionControl,
  useSettingsStore,
} from "@/store/settings";
import { features, isWeb } from "@/lib/target";
import { setBindersOn, useBinderChoice } from "@/lib/binders";
import { useAccountStore } from "@/store/account";
import { useAssistantStore } from "@/store/assistant";
import { reportsBuiltIn } from "@/lib/monitoring";
import { languageCodes } from "@/lib/languages";
import { t } from "@scholarkit/i18n";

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

/**
 * Polemic's settings, in the dialog all three apps share (@scholarkit/settings): the shared
 * sections first, then Polemic's own (Editor, Writing, Compile, Git).
 */
export function SettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [section, setSection] = useState<string>("general");
  const requestedSection = useSettingsStore((s) => s.settingsSection);
  const clearSettingsSection = useSettingsStore((s) => s.clearSettingsSection);

  const bindersOn = useBinderChoice();
  const account = useAccountStore((s) => s.status);
  const memoryOn = useAssistantStore((s) => s.memory !== null);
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

  const sections: SectionDef[] = [
    {
      id: "general",
      label: t("General"),
      icon: <SlidersHorizontal />,
      intro: features.localFiles
        ? t("Language, startup, where projects live and your name on suggestions.")
        : t("Language, startup and your name on suggestions."),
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
                  onChange={(v) => void setReopenLastProject(v)}
                  label={t("Reopen the last project")}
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
                  onChange={(v) => void setAutoIncludeNewFiles(v)}
                  label={t("Add new files to the main document")}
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
                  onChange={(v) => void setErrorReports(v)}
                  label={t("Send error reports")}
                />
              ),
            },
          ],
        },
      ],
    },
    {
      id: "appearance",
      label: t("Appearance"),
      icon: <Palette />,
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
              after: <ThemeTiles value={theme} onChange={(v) => void setTheme(v)} />,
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
                <Segmented
                  value={caretStyle}
                  label={t("Shape")}
                  onChange={(value) => void setCaretStyle(value)}
                  options={[
                    { value: "line", label: t("Line") },
                    { value: "block", label: t("Block") },
                  ]}
                />
              ),
            },
            {
              id: "cursor-color",
              label: t("Color"),
              description: t("Theme follows light and dark; custom keeps one color."),
              keywords: t("caret text cursor colour color"),
              control: (
                <>
                  {caretColor === "custom" && (
                    <input
                      type="color"
                      title={t("Custom cursor color")}
                      className="h-7 w-8 cursor-pointer rounded-md border bg-transparent p-0.5"
                      value={caretCustomColor}
                      onChange={(e) => void setCaretCustomColor(e.target.value)}
                    />
                  )}
                  <Segmented
                    value={caretColor}
                    label={t("Color")}
                    onChange={(value) => void setCaretColor(value)}
                    options={[
                      { value: "primary", label: t("Theme") },
                      { value: "custom", label: t("Custom") },
                    ]}
                  />
                </>
              ),
            },
          ],
        },
      ],
    },
    {
      id: "assistant",
      label: t("Assistant"),
      icon: <Sparkles />,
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
              label: t("Show it as"),
              description: t(
                "A floating bar, or a panel on the right with the whole conversation.",
              ),
              keywords: t("assistant floating bar docked side panel layout"),
              control: (
                <Select
                  value={assistantLayout}
                  onValueChange={(v) =>
                    void setAssistantLayout(v === "docked" ? "docked" : "floating")
                  }
                >
                  <SelectTrigger className="w-44" aria-label={t("Show it as")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="floating">
                      {t("A bar over the editor")}
                    </SelectItem>
                    <SelectItem value="docked">{t("A panel on the right")}</SelectItem>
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
        {
          title: t("Memory"),
          hidden: !memoryOn,
          rows: [
            {
              id: "assistant-memory",
              label: t("Memory"),
              keywords: t("memory remember forget clear notes"),
              control: null,
            },
          ],
          content: <MemorySettingsSection />,
          bare: true,
        },
      ],
    },
    {
      id: "sources",
      label: t("Sources"),
      icon: <BookOpen />,
      intro: t("Where citations come from: your binders, Zotero and BibTeX files."),
      cards: [
        {
          title: t("Your binders"),
          rows: [
            {
              id: "binders",
              label: t("Binders in your account"),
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
                  onChange={(v) => setBindersOn(v)}
                  label={t("Binders in your account")}
                />
              ),
            },
          ],
        },
        {
          title: t("Zotero and BibTeX files"),
          rows: [
            {
              id: "sources",
              label: t("Zotero and BibTeX files"),
              description: t(
                "The .bib files and Zotero libraries that “Add from Sources…” searches.",
              ),
              keywords: t(
                "zotero bibtex bib references citations sources bibliography",
              ),
              control: null,
            },
          ],
          content: <SourcesSettingsCard />,
        },
      ],
    },
    {
      id: "account",
      label: t("Account"),
      icon: <UserRound />,
      intro: features.desktopAccount
        ? t(
            "Your Scholarkit account: your plan and how much of it you've used. Local features never need an account.",
          )
        : t("Your Scholarkit account: your plan and how much of it you've used."),
      cards: [
        {
          title: t("Scholarkit account"),
          rows: [
            {
              id: "account",
              label: t("Scholarkit account"),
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
      id: "updates",
      hidden: !updater,
      label: t("Updates"),
      icon: <RefreshCw />,
      intro: t("New versions of Polemic, and when it looks for them."),
      cards: [
        {
          title: t("Updates"),
          rows: [
            {
              id: "updates-auto",
              label: t("Check for updates automatically"),
              keywords: t(
                "update upgrade new version release download install restart",
              ),
              control: null,
            },
            {
              id: "updates-version",
              label: t("Version"),
              keywords: t("version about check now latest"),
              control: null,
            },
          ],
          content: updater ? <UpdatesSettingsSection updater={updater} /> : null,
          bare: true,
        },
      ],
    },
    {
      id: "editor",
      own: true,
      label: t("Editor"),
      icon: <PencilLine />,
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
                  onChange={(v) => void setSupsubBraces(v)}
                  label={t("Braces after ^ and _")}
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
                  onChange={(v) => void setConvertDoubleDollar(v)}
                  label={t("Turn $$ into \\[ \\]")}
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
                  onChange={(v) => void setMathPreviewEngine(v ? "katex" : "off")}
                  label={t("Math preview on hover")}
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
                  onChange={(v) => void setFormatOnSave(v)}
                  label={t("Format on save")}
                />
              ),
            },
          ],
        },
      ],
    },
    {
      id: "writing",
      own: true,
      label: t("Writing"),
      icon: <SpellCheck />,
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
                  onChange={(v) => void setSpellcheck(v)}
                  label={t("Check spelling")}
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
                  onChange={(v) => void setGrammar({ ...grammar, enabled: v })}
                  label={t("Check grammar and style")}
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
      own: true,
      hidden: !features.localTex,
      label: t("Compile"),
      icon: <Package />,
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
      id: "git",
      own: true,
      hidden: !features.versionControl,
      label: t("Git"),
      icon: <GitBranch />,
      intro: t(
        "How Polemic keeps your history, and accounts for private remotes over HTTPS. SSH remotes use your keys and agent and need nothing here.",
      ),
      cards: [
        {
          title: t("Version control"),
          rows: [
            {
              id: "version-control",
              label: t("Track changes with"),
              description: gitAvailable
                ? t("Git when it is installed, snapshots otherwise.")
                : t("Git is not installed, so snapshots are used."),
              keywords: t("git snapshots backup history version control"),
              control: (
                <Segmented
                  value={versionControl}
                  label={t("Track changes with")}
                  onChange={(value) => void setVersionControl(value)}
                  options={[
                    {
                      value: "git",
                      label: t("Git"),
                      disabled: !gitAvailable,
                      title: gitAvailable ? undefined : t("Git is not installed"),
                    },
                    { value: "snapshots", label: t("Snapshots") },
                  ]}
                />
              ),
            },
          ],
        },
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
  ];

  // A targeted open (the Sources… menu item, a link in a row) lands on its section until the
  // user picks another.
  const shown = requestedSection ?? section;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="h-[608px] max-h-[calc(100dvh-2rem)] w-[880px] max-w-[calc(100vw-2rem)] gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[calc(100vw-2rem)]"
      >
        <Settings
          sections={sections}
          section={shown}
          onSectionChange={(id) => {
            setSection(id);
            if (requestedSection !== null) clearSettingsSection();
          }}
          // The product name and version, the same in every language.
          app={{ name: "Polemic", icon: <PolemicMark /> }}
          title={<DialogTitle>{t("Settings")}</DialogTitle>}
          footer={`Polemic ${__APP_VERSION__}`}
          onClose={() => onOpenChange(false)}
          startOnSection={requestedSection !== null}
        />
      </DialogContent>
    </Dialog>
  );
}
