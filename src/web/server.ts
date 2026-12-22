import { t } from "@scholarkit/i18n";
import { signInPage } from "@scholarkit/account-menu/addresses";
/**
 * The browser build's way to the Scholarkit server: the same origin, signed in
 * with the services app's session cookie. Request and answer shapes
 * follow packages/contracts in dwarsbit/scholarkit.
 */

/** A project as GET /api/projects lists it. */
export interface ServerProject {
  id: string;
  name: string;
  role: "owner" | "editor" | "commenter" | "viewer";
  owner: { id: string; name: string };
  source: "desktop" | "linked" | "online";
  /** False for commenters and viewers, and for projects published from the desktop app. */
  writable: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A non-2xx answer: the status and the server's `{ error, message }`. */
export class ServerError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly body: Record<string, unknown> = {},
    readonly retryAfter: number | null = null,
  ) {
    super(message);
  }
}

/** Where the account signs people in, and brings them back here. */
export function signInUrl(): string {
  return signInPage(window.location.href);
}

/** Off to the sign-in page; the promise never settles, the page goes. */
export function goSignIn(): Promise<never> {
  window.location.assign(signInUrl());
  return new Promise<never>(() => {});
}

const UNREACHABLE = t("Could not reach Polemic. Check your connection and try again.");
const UNREADABLE = t(
  "Polemic sent an answer this page can't read. Reload the page to try again.",
);

/** A request to the API: JSON in (`json`) and out, or raw bytes out (`bytes`). */
export async function request<T>(
  path: string,
  init: RequestInit & { json?: unknown; bytes?: boolean } = {},
): Promise<T> {
  const { json, bytes, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (json !== undefined) headers.set("content-type", "application/json");
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      ...rest,
      headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ServerError(0, "unreachable", UNREACHABLE);
  }
  if (response.status === 401) return goSignIn();
  if (!response.ok) throw await errorOf(response);
  if (response.status === 204) return undefined as T;
  if (bytes) return (await response.arrayBuffer()) as T;
  // Anything but the API's JSON (a web page from a misrouted proxy, say).
  if (!response.headers.get("content-type")?.includes("json")) {
    throw new ServerError(response.status, "unreadable", UNREADABLE);
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new ServerError(response.status, "unreadable", UNREADABLE);
  }
}

async function errorOf(response: Response): Promise<ServerError> {
  let body: Record<string, unknown> = {};
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    // Not JSON: a proxy's page.
  }
  if (body.error === "two_step_required") showTwoStepPage(body);
  const retry = Number(response.headers.get("retry-after"));
  return new ServerError(
    response.status,
    typeof body.error === "string" ? body.error : "",
    typeof body.message === "string" && body.message !== ""
      ? body.message
      : t("Polemic answered {status}.", { status: response.status }),
    body,
    Number.isFinite(retry) && retry > 0 ? retry : null,
  );
}

/** Bytes from the API (assets, compile outputs). */
export async function fetchBytes(
  url: string,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const buffer = await request<ArrayBuffer>(url, { signal, bytes: true });
  return new Uint8Array(buffer);
}

/**
 * Where this page fetches a compile output: the link's path on its own origin. The API
 * names its account host (PUBLIC_URL), which answers no requests from other hosts'
 * pages, so the browser would block the download. Null for a link that isn't to an
 * output, as cloud_compile.rs refuses one.
 */
export function outputPath(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link, "http://same-origin.invalid");
  } catch {
    return null;
  }
  return url.pathname.startsWith("/api/compile/outputs/") ? url.pathname : null;
}

/**
 * A team the project is shared with asks for two-step verification, and this sign-in didn't use
 * it: the account's page explains what to do.
 */
function showTwoStepPage(body: Record<string, unknown>): void {
  const team = body.team as { name?: unknown } | undefined;
  const query = new URLSearchParams();
  if (typeof team?.name === "string") query.set("team", team.name);
  if (body.providersCount === true) query.set("providers", "1");
  const search = query.toString();
  window.location.assign(`/two-step-required${search ? `?${search}` : ""}`);
}
