import { t, tn } from "@scholarkit/i18n";

export type Plan = "free" | "plus" | "pro";

/** 30 seconds, 4 minutes. */
export function limitText(seconds: number): string {
  return seconds % 60 === 0
    ? tn(seconds / 60, "{count} minute", "{count} minutes")
    : tn(seconds, "{count} second", "{count} seconds");
}

/**
 * The issue for a compile with Polemic that its plan's limit stopped: what happened, what the
 * plans allow, and the usual cause. Without the limit (a server from before the limits per
 * plan), the old four minutes.
 */
export function limitIssue(
  limitSeconds: number | undefined,
  plan: Plan | undefined,
): { message: string; hint: string } {
  const limit = limitText(limitSeconds ?? 240);
  const cause = t(
    "Large images, TikZ drawings and macros that loop are the usual cause of slow compiles.",
  );
  const message = t("This compile stopped after {limit}.", { limit });
  if (plan === "free")
    return {
      message,
      hint: `${t("On Free, a compile can run for up to {limit}. Plus and Pro allow longer compiles, on faster servers.", { limit })} ${cause}`,
    };
  if (plan === "plus")
    return {
      message,
      hint: `${t("On Plus, a compile can run for up to {limit}. Pro allows longer compiles.", { limit })} ${cause}`,
    };
  return { message, hint: cause };
}
