/**
 * The account commands in the browser: the services app's session
 * stands in for the desktop app's sign-in. Signing in happens before
 * the editor shows (src/web/start.tsx), so these only read the account
 * and sign out.
 */

import { errorText } from "@/lib/error-text";
import type {
  AccountStatus,
  AccountUsage,
  AccountUser,
  LookupAnswer,
} from "@/lib/tauri";
import { t } from "@scholarkit/i18n";
import { request, ServerError } from "@/web/server";
import { signInPage } from "@scholarkit/account-menu/addresses";

async function status(): Promise<AccountStatus> {
  const server = window.location.origin;
  try {
    const user = await request<AccountUser>("/api/me");
    return { server, signedIn: true, user, problem: null, avatar: user.image ?? null };
  } catch (e) {
    // Signed in (the page needs it), but who it is can't be said now.
    const problem = errorText(e);
    return { server, signedIn: true, user: null, problem, avatar: null };
  }
}

async function usage(): Promise<AccountUsage | null> {
  try {
    return await request<AccountUsage>("/api/usage");
  } catch (e) {
    // A server without plans has no usage to show.
    if (e instanceof ServerError && e.status === 404) return null;
    throw e;
  }
}

/** An /api/lookup/ path, with the status and body as the desktop command answers them. */
async function lookup(args: Record<string, unknown>): Promise<LookupAnswer> {
  const path = String(args.path ?? "");
  if (!path.startsWith("/api/lookup/"))
    throw new Error("Only lookups go through here.");
  let response: Response;
  try {
    response = await fetch(path, { credentials: "same-origin" });
  } catch {
    throw new ServerError(0, "unreachable", t("Could not reach Polemic."));
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: a proxy's page.
  }
  return { status: response.status, body };
}

/** What a lookup may be asked with a body, as the desktop command allows it. */
const LOOKUP_POSTS = [
  "/api/lookup/binders/citations/check",
  "/api/lookup/molecule-names",
  "/api/lookup/notices",
  "/api/lookup/references",
];

/** A lookup with a body, with the status and body as the desktop command answers them. */
async function lookupPost(args: Record<string, unknown>): Promise<LookupAnswer> {
  const path = String(args.path ?? "");
  if (!LOOKUP_POSTS.includes(path)) throw new Error("Only lookups go through here.");
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: String(args.json ?? ""),
    });
  } catch {
    throw new ServerError(0, "unreachable", t("Could not reach Polemic."));
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: a proxy's page.
  }
  return { status: response.status, body };
}

/** One request with the session, with the status and body as the desktop commands answer them. */
async function passOn(args: Record<string, unknown>): Promise<LookupAnswer> {
  const json = typeof args.json === "string" ? args.json : null;
  let response: Response;
  try {
    response = await fetch(String(args.path ?? ""), {
      method: String(args.method ?? "GET"),
      credentials: "same-origin",
      headers: json === null ? undefined : { "content-type": "application/json" },
      body: json ?? undefined,
    });
  } catch {
    throw new ServerError(0, "unreachable", t("Could not reach Polemic."));
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: a proxy's page.
  }
  return { status: response.status, body };
}

/** A request of the assistant's memory. */
async function memory(args: Record<string, unknown>): Promise<LookupAnswer> {
  const route = String(args.path ?? "").split("?")[0];
  if (
    route !== "/api/assistant/memory" &&
    route !== "/api/assistant/memory/settings" &&
    route !== "/api/assistant/memory/context"
  )
    throw new Error("Only the assistant's memory goes through here.");
  return passOn(args);
}

/** The paths `account_tasks` sends, as the desktop app's `tasks_request` and `notifications_request`. */
const TASK_PATHS = [
  /^\/api\/tasks(\/[\w-]+(\/(stop|again|later))?)?$/,
  // The account's notifications share the tray's connection.
  /^\/api\/notifications(\?[\w=&.:%-]*)?$/,
  /^\/api\/notifications\/(read|file)$/,
  /^\/api\/notifications\/[\w-]+\/answer(\?[\w=&.:%-]*)?$/,
  /^\/api\/projects\/[\w-]+\/comments\/[\w-]+\/notice$/,
];

/** A request about the account's work in the background, or its notifications. */
async function tasks(args: Record<string, unknown>): Promise<LookupAnswer> {
  const path = String(args.path ?? "");
  if (!TASK_PATHS.some((allowed) => allowed.test(path)))
    throw new Error("Only work in the background goes through here.");
  return passOn(args);
}

/** A message to support, sent with the session; answers the status as the desktop command does. */
async function feedback(args: Record<string, unknown>): Promise<LookupAnswer> {
  const method = String(args.method ?? "GET");
  const path = String(args.path ?? "");
  const route = path.split("?")[0];
  if (
    !(method === "POST" && path === "/api/feedback") &&
    !(method === "POST" && path === "/api/activation") &&
    !(method === "GET" && route === "/api/feedback/prompt")
  )
    throw new Error("Only ratings go through here.");
  const json = typeof args.json === "string" ? args.json : null;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: json === null ? undefined : { "content-type": "application/json" },
      body: json ?? undefined,
    });
  } catch {
    throw new ServerError(0, "unreachable", t("Could not reach Polemic."));
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: a proxy's page.
  }
  return { status: response.status, body };
}

async function support(args: Record<string, unknown>): Promise<LookupAnswer> {
  let response: Response;
  try {
    response = await fetch("/api/support", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: String(args.json ?? "{}"),
    });
  } catch {
    throw new ServerError(0, "unreachable", t("Could not reach Polemic."));
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: a proxy's page.
  }
  return { status: response.status, body };
}

async function signOut(): Promise<void> {
  await request("/api/auth/sign-out", { method: "POST", json: {} });
  window.location.assign(signInPage());
}

export const accountCommands = {
  account_status: status,
  account_usage: usage,
  account_lookup: lookup,
  account_lookup_post: lookupPost,
  account_memory: memory,
  account_tasks: tasks,
  account_feedback: feedback,
  account_support: support,
  account_sign_out: signOut,
};
