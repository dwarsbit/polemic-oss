import { useEffect, useRef, useState } from "react";
import {
  Image as ImageIcon,
  LayoutPanelTop,
  LoaderCircle,
  Presentation,
  Sparkles,
  Table,
} from "lucide-react";
import { AssistantPlans } from "@scholarkit/assistant";
import { t } from "@scholarkit/i18n";
import { cn } from "cn";
import { useSource } from "@/components/Assistant";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { ToggleButton } from "@/components/ui/toggle-button";
import { ToggleButtonGroup } from "@/components/ui/toggle-button-group";
import {
  POSTER_COLORS,
  POSTER_SIZES,
  slidesFor,
  type DraftOptions,
  type PosterColor,
  type PosterSize,
  type TalkMinutes,
} from "@/lib/drafts/draft";
import type { Paper } from "@/lib/drafts/paper";
import { openPaper, runDraft } from "@/lib/drafts/run";
import { errorText } from "@/lib/error-text";
import { useAssistantStore } from "@/store/assistant";
import { useSettingsStore } from "@/store/settings";

/** Figures a draft uses unless the author says otherwise. */
const FIRST_FIGURES = 4;

const COLOR_NAMES: Record<PosterColor, string> = {
  plum: t("Plum"),
  rust: t("Rust"),
  petrol: t("Petrol"),
  slate: t("Slate"),
  ochre: t("Ochre"),
  ink: t("Ink"),
};

const SWATCH: Record<PosterColor, string> = {
  plum: "#623E64",
  rust: "#9A4A1C",
  petrol: "#0F5B62",
  slate: "#34508A",
  ochre: "#8A6414",
  ink: "#26232A",
};

/** A label over a control. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

/** Joined buttons for a short choice. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <ToggleButtonGroup
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T);
      }}
    >
      {options.map((option) => (
        <ToggleButton key={option.value} value={option.value} size="sm">
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

/**
 * Draft talk or poster: the assistant writes talk.tex (Beamer) or
 * poster.tex (tikzposter) from the main file, next to it. The dialog
 * stays open while it drafts, and closes once the draft opens.
 */
export function DraftDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const source = useSource();
  const [found, setFound] = useState<{ path: string; paper: Paper } | null>(null);
  const [kind, setKind] = useState<"talk" | "poster">("talk");
  const [minutes, setMinutes] = useState<TalkMinutes>(15);
  const [audience, setAudience] = useState<"specialists" | "mixed">("specialists");
  const [notes, setNotes] = useState(true);
  const [questions, setQuestions] = useState(true);
  const [size, setSize] = useState<PosterSize>("a0");
  const [landscape, setLandscape] = useState(false);
  const [columns, setColumns] = useState(3);
  const [color, setColor] = useState<PosterColor>("plum");
  const [qr, setQr] = useState("");
  const [use, setUse] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void useAssistantStore.getState().refreshUsage();
    void openPaper()
      .then((next) => {
        if (cancelled) return;
        if (next === null) {
          setProblem(t("Set a main file first: drafts start from it."));
          return;
        }
        setFound(next);
        setProblem(null);
        setUse(next.paper.figures.slice(0, FIRST_FIGURES).map((figure) => figure.id));
      })
      .catch((error: unknown) => {
        if (!cancelled) setProblem(errorText(error));
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => () => running.current?.abort(), []);

  const close = () => {
    running.current?.abort();
    running.current = null;
    setBusy(false);
    setProblem(null);
    onOpenChange(false);
  };

  const draft = async () => {
    if (found === null) return;
    const options: DraftOptions =
      kind === "talk"
        ? { kind, minutes, audience, notes, questions, use }
        : { kind, size, landscape, columns, color, qr, use };
    const controller = new AbortController();
    running.current = controller;
    setBusy(true);
    setProblem(null);
    try {
      await runDraft(found.path, found.paper, options, controller.signal);
      if (!controller.signal.aborted) close();
    } catch (error) {
      if (controller.signal.aborted) return;
      setProblem(errorText(error));
      setBusy(false);
    }
  };

  const toggle = (id: string, on: boolean) =>
    setUse((before) => (on ? [...before, id] : before.filter((one) => one !== id)));

  const paper = found?.paper;
  const pieces = paper
    ? [
        ...paper.figures.map((figure) => ({
          id: figure.id,
          icon: ImageIcon,
          name: figure.caption ? `${figure.label} · ${figure.caption}` : figure.label,
          where: t("From {file}", { file: figure.images.join(", ") }),
        })),
        ...paper.tables.map((table) => ({
          id: table.id,
          icon: Table,
          name: table.caption ? `${table.label} · ${table.caption}` : table.label,
          where: table.section
            ? t("A table in {section}", { section: table.section })
            : t("A table"),
        })),
      ]
    : [];
  const ours = source.usage?.kind === "ours" || source.plus;
  const name = found?.path.split("/").pop() ?? "main.tex";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-[32rem]">
        <DialogHeader>
          <DialogTitle>{t("Draft talk or poster")}</DialogTitle>
          <DialogDescription>
            {kind === "talk"
              ? t(
                  "The draft is a new Beamer file next to {paper}, which doesn’t change. Each frame says which section it comes from.",
                  { paper: name },
                )
              : t(
                  "The draft is a new tikzposter file next to {paper}, which doesn’t change. Each block says which section it comes from.",
                  { paper: name },
                )}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid min-w-0 gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void draft();
          }}
        >
          <fieldset disabled={busy} className="grid min-w-0 gap-3">
            <ToggleButtonGroup
              type="single"
              aria-label={t("Draft")}
              value={kind}
              className="w-full"
              onValueChange={(next) => {
                if (next === "talk" || next === "poster") setKind(next);
              }}
            >
              <ToggleButton value="talk" size="sm" className="flex-1">
                <Presentation />
                {t("Talk")}
              </ToggleButton>
              <ToggleButton value="poster" size="sm" className="flex-1">
                <LayoutPanelTop />
                {t("Poster")}
              </ToggleButton>
            </ToggleButtonGroup>

            {kind === "talk" ? (
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
                <Field label={t("Length")}>
                  <Select
                    value={String(minutes)}
                    onValueChange={(value) => setMinutes(Number(value) as TalkMinutes)}
                  >
                    <SelectTrigger className="h-7 w-full" aria-label={t("Length")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {([10, 15, 20] as const).map((value) => (
                        <SelectItem key={value} value={String(value)}>
                          {t("{minutes} minutes · about {slides} slides", {
                            minutes: value,
                            slides: slidesFor(value),
                          })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={t("Audience")}>
                  <Choice
                    label={t("Audience")}
                    value={audience}
                    options={[
                      { value: "specialists", label: t("Specialists") },
                      { value: "mixed", label: t("Mixed room") },
                    ]}
                    onChange={setAudience}
                  />
                </Field>
              </div>
            ) : (
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
                <Field label={t("Size")}>
                  <Select
                    value={size}
                    onValueChange={(value) => setSize(value as PosterSize)}
                  >
                    <SelectTrigger className="h-7 w-full" aria-label={t("Size")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {POSTER_SIZES.map((one) => (
                        <SelectItem key={one.id} value={one.id}>
                          {`${one.label} · ${one.mm}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Choice
                    label={t("Orientation")}
                    value={landscape ? "landscape" : "portrait"}
                    options={[
                      { value: "portrait", label: t("Portrait") },
                      { value: "landscape", label: t("Landscape") },
                    ]}
                    onChange={(value) => setLandscape(value === "landscape")}
                  />
                </Field>
                <Field label={t("Columns")}>
                  <Choice
                    label={t("Columns")}
                    value={String(columns)}
                    options={["2", "3", "4"].map((value) => ({ value, label: value }))}
                    onChange={(value) => setColumns(Number(value))}
                  />
                  <Select
                    value={color}
                    onValueChange={(value) => setColor(value as PosterColor)}
                  >
                    <SelectTrigger className="h-7 w-full" aria-label={t("Color")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {POSTER_COLORS.map((one) => (
                        <SelectItem key={one} value={one}>
                          <span
                            aria-hidden
                            className="size-3 rounded-sm"
                            style={{ background: SWATCH[one] }}
                          />
                          {COLOR_NAMES[one]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <div className="col-span-2">
                  <Field label={t("QR code link (optional)")}>
                    <Input
                      className="h-7 text-[13px]"
                      value={qr}
                      placeholder="https://doi.org/…"
                      aria-label={t("QR code link (optional)")}
                      onChange={(event) => setQr(event.target.value)}
                    />
                  </Field>
                </div>
              </div>
            )}

            {pieces.length > 0 && (
              <Field label={t("Figures and tables to use")}>
                <ul className="max-h-40 overflow-y-auto rounded-md border">
                  {pieces.map((piece) => (
                    <li key={piece.id} className="border-b last:border-b-0">
                      <label className="flex min-h-7 min-w-0 items-center gap-2 px-2 py-1">
                        <input
                          type="checkbox"
                          className="size-3.5 accent-tint"
                          checked={use.includes(piece.id)}
                          onChange={(event) => toggle(piece.id, event.target.checked)}
                        />
                        <piece.icon
                          className="size-4 flex-none text-muted-foreground"
                          aria-hidden
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-[13px]">
                            {piece.name}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {piece.where}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </Field>
            )}

            {kind === "talk" && (
              <div className="grid gap-1.5">
                <label className="flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    className="size-3.5 accent-tint"
                    checked={notes}
                    onChange={(event) => setNotes(event.target.checked)}
                  />
                  {t("Write speaker notes for each slide")}
                </label>
                <label className="flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    className="size-3.5 accent-tint"
                    checked={questions}
                    onChange={(event) => setQuestions(event.target.checked)}
                  />
                  {t("End with a slide for questions")}
                </label>
              </div>
            )}
          </fieldset>

          {(problem || source.blocked || busy) && (
            <div
              className={cn(
                "flex items-start gap-2 text-xs leading-relaxed",
                problem || source.blocked
                  ? "text-destructive"
                  : "text-muted-foreground",
              )}
              role={problem ? "alert" : "status"}
            >
              {busy && !problem && (
                <LoaderCircle
                  className="mt-px size-3.5 flex-none animate-spin"
                  aria-hidden
                />
              )}
              <span className="min-w-0 flex-1">
                {problem ??
                  source.blocked ??
                  (kind === "talk"
                    ? t("Drafting the talk… This takes up to a minute.")
                    : t("Drafting the poster… This takes up to a minute."))}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 border-t pt-3">
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {ours
                ? t("With Plus and Pro, from your assistant allowance")
                : t("Uses {model}", { model: source.label })}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={close}>
              {t("Cancel")}
            </Button>
            {source.plus ? (
              <AssistantPlans />
            ) : source.blocked ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  close();
                  useSettingsStore.getState().openSettings("assistant");
                }}
              >
                {t("Open settings")}
              </Button>
            ) : (
              <Button type="submit" size="sm" disabled={busy || found === null}>
                <Sparkles />
                {kind === "talk" ? t("Draft talk") : t("Draft poster")}
              </Button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
