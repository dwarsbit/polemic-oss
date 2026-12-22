/**
 * The LanguageTool client, for builds without the desktop app's Rust
 * side (the browser build): a port of the LanguageTool half of
 * src-tauri/src/grammar.rs. Blocks are joined into as few /check
 * requests as the endpoint's limit allows, and the matches split back.
 * Offsets are UTF-16 units, as Java and JavaScript count.
 */

import type { GrammarError } from "@/lib/tauri";
import { t } from "@scholarkit/i18n";

export {
  chunkBlocks,
  joinBlocks,
  SEPARATOR,
  splitMatches,
  type LtMatch,
} from "@scholarkit/writing/languagetool";

/** The Scholarkit server's limit per check (GRAMMAR_MAX_CHARS). */
export const POLEMIC_MAX_CHARS = 100_000;

/** How long to wait when a 429 carries no usable Retry-After. */
export const DEFAULT_RETRY_AFTER = 60;

const grammarError = (
  kind: GrammarError["kind"],
  message: string,
  retryAfter: number | null = null,
): GrammarError => ({ kind, message, retryAfter });

export function rateLimited(seconds: number): GrammarError {
  return grammarError(
    "rateLimited",
    t("Too many grammar checks. Checking again in {seconds} s.", { seconds }),
    seconds,
  );
}

/** The error for a non-2xx answer of a Scholarkit server, as grammar.rs
 *  maps them; LanguageTool's own 4xx text passes through. */
export function errorFor(
  status: number,
  retryAfter: string | null,
  body: string,
): GrammarError {
  if (status === 401) {
    return grammarError("signedOut", t("Sign in again to check grammar with Polemic."));
  }
  if (status === 402) {
    return grammarError(
      "planRequired",
      t("Grammar checking with Polemic needs a paid plan on this server."),
    );
  }
  if (status === 404) {
    return grammarError(
      "unavailable",
      t("This Scholarkit server has no grammar checking."),
    );
  }
  if (status === 413)
    return grammarError("tooLong", t("A paragraph is too long to check."));
  if (status === 429) {
    const seconds = /^\s*\d+\s*$/.test(retryAfter ?? "")
      ? Number(retryAfter)
      : DEFAULT_RETRY_AFTER;
    return rateLimited(Math.min(3600, Math.max(1, seconds)));
  }
  if (status >= 500) {
    return grammarError(
      "unavailable",
      t("Polemic grammar checking is unavailable right now."),
    );
  }
  const text = body.trim();
  return grammarError(
    "failed",
    text === "" || text.startsWith("<") || text.startsWith("{")
      ? `LanguageTool answered ${status}`
      : `LanguageTool: ${[...text].slice(0, 300).join("")}`,
  );
}
