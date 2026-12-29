import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { limitText } from "@/lib/compile-limit";
import { cancelCompile } from "@/lib/tauri";
import { usePreviewStore, type CompileWait } from "@/store/preview";
import { t, tn } from "@scholarkit/i18n";

/** Seconds a compile runs before the status bar shows how long. */
const SHOW_TIME_AFTER = 10;
/** Seconds a compile runs before the preview shows the card. */
const SHOW_CARD_AFTER = 20;
/** Seconds a compile waits for a server before the app says so: most start within one. */
const SHOW_WAIT_AFTER = 4;

/** Whole seconds since `since`, counting up while mounted. */
export function useSeconds(since: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [since]);
  return since === null ? 0 : Math.max(0, Math.floor((now - since) / 1_000));
}

/** 3:48 */
function clock(seconds: number): string {
  const s = seconds % 60;
  return `${Math.floor(seconds / 60)}:${s < 10 ? "0" : ""}${s}`;
}

/** 3 min 48 s */
function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const s = seconds % 60;
  return minutes > 0
    ? t("{minutes} min {seconds} s", { minutes, seconds: s })
    : t("{seconds} s", { seconds: s });
}

/** The status bar's words while compiling: where a compile with Polemic is. */
export function compilingText(progress: CompileWait | null, seconds: number): string {
  if (progress?.state === "queued" && seconds >= SHOW_WAIT_AFTER) {
    return progress.ahead
      ? t("Waiting · {count} ahead", { count: progress.ahead })
      : t("Waiting for a compile server");
  }
  if (progress?.state === "running" && seconds >= SHOW_TIME_AFTER) {
    return t("Compiling… {time}", { time: clock(seconds) });
  }
  return t("Compiling…");
}

/** The lines of a paragraph on the skeleton, in % of the page's text width. */
const PARAGRAPHS = [
  [100, 97, 99, 62],
  [98, 100, 95, 99, 41],
  [100, 96, 98, 100, 97, 74],
  [97, 100, 55],
];

/** The first page while the first PDF is made: a paper's shape, as wide as the page will be. */
export function PageSkeleton() {
  const bar = "rounded-full bg-mauve-200";
  return (
    <div role="status" className="aspect-[1/1.414] w-full border-b bg-white shadow-sm">
      <span className="sr-only">{t("Compiling…")}</span>
      <div
        aria-hidden
        className="flex h-full animate-pulse flex-col px-[14%] pt-[14%] motion-reduce:animate-none"
      >
        <div className={`${bar} mx-auto h-[2.2%] w-3/4`} />
        <div className={`${bar} mx-auto mt-[3%] h-[1.2%] w-1/3`} />
        <div className="mt-[8%] flex flex-1 flex-col gap-[4%]">
          {PARAGRAPHS.map((lines, index) => (
            <div key={index} className="space-y-[1.8%]">
              {lines.map((width, line) => (
                <div
                  key={line}
                  className={`${bar} h-[0.45em]`}
                  style={{ width: `${width}%` }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Over the preview while a compile with Polemic waits in line or runs a while. */
export function CompileWaitCard() {
  const progress = usePreviewStore((s) =>
    s.status === "compiling" ? s.progress : null,
  );
  const seconds = useSeconds(progress?.since ?? null);
  if (!progress) return null;
  if (seconds < (progress.state === "queued" ? SHOW_WAIT_AFTER : SHOW_CARD_AFTER))
    return null;
  const stop = () => void cancelCompile().catch(() => {});

  return (
    <div className="pointer-events-none sticky top-0 z-20 flex h-0 items-start justify-center">
      <div
        role="status"
        className="pointer-events-auto mt-24 w-80 space-y-2 rounded-lg border bg-card p-4 text-sm shadow-sm"
      >
        {progress.state === "queued" ? (
          <>
            <p className="font-medium">{t("Waiting for a compile server")}</p>
            <p className="text-muted-foreground">
              {progress.ahead
                ? tn(
                    progress.ahead,
                    "{count} compile is ahead of yours. Yours starts as soon as a server is free.",
                    "{count} compiles are ahead of yours. Yours starts as soon as a server is free.",
                  )
                : t("Yours is next. It starts as soon as a server is free.")}
            </p>
            <Button variant="outline" size="sm" onClick={stop}>
              {t("Cancel")}
            </Button>
          </>
        ) : (
          <>
            <p className="font-medium">
              {t("Compiling · {time}", { time: duration(seconds) })}
            </p>
            {progress.limitSeconds !== null && (
              <div className="h-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-[width] duration-1000"
                  style={{
                    width: `${Math.min(100, (seconds / progress.limitSeconds) * 100)}%`,
                  }}
                />
              </div>
            )}
            <p className="text-muted-foreground">
              {progress.limitSeconds !== null
                ? t(
                    "On your plan, a compile can run for up to {limit}. You can keep writing. Keep this window open until the PDF is here.",
                    { limit: limitText(progress.limitSeconds) },
                  )
                : t(
                    "You can keep writing. Keep this window open until the PDF is here.",
                  )}
            </p>
            <Button variant="outline" size="sm" onClick={stop}>
              {t("Stop compiling")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
