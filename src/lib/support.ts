import type { FeedbackSubmission, SupportMessage } from "@scholarkit/account-menu";
import { accountFeedback, accountSupport } from "@/lib/tauri";

let opener: (() => void) | null = null;

/** Set by the component inside the support provider, so the app menu can open the dialog. */
export function setSupportOpener(open: (() => void) | null) {
  opener = open;
}

/** Opens Contact support, from the Help menu. */
export function openContactSupport() {
  opener?.();
}

/**
 * Sends a message to support through the account's server: signed in, the server knows who
 * sent it and emails them a copy; signed out, the message carries the email typed in.
 */
export async function sendSupportMessage(message: SupportMessage): Promise<void> {
  const { status, body } = await accountSupport(JSON.stringify(message));
  if (status >= 200 && status < 300) return;
  // The server's own words when it has them (too many messages); else the dialog's.
  const said = (body as { message?: unknown } | null)?.message;
  throw new Error(status !== 500 && typeof said === "string" ? said : "");
}

/** Rate your experience (POST /api/feedback) through the account's server, signed in. */
export async function sendRating(feedback: FeedbackSubmission): Promise<void> {
  const { status, body } = await accountFeedback("POST", "/api/feedback", feedback);
  if (status >= 200 && status < 300) return;
  const said = (body as { message?: unknown } | null)?.message;
  throw new Error(status !== 500 && typeof said === "string" ? said : "");
}

let activationSent = false;

/**
 * Tells the account's server that the account took Polemic's first real step (POST
 * /api/activation), at most once a session; the server counts the first time only. Never
 * throws: signed out, it tries again next time.
 */
export async function reportActivation(): Promise<void> {
  if (activationSent) return;
  activationSent = true;
  try {
    const { status } = await accountFeedback("POST", "/api/activation", {
      app: "polemic",
    });
    if (status === 401) activationSent = false;
  } catch {
    activationSent = false;
  }
}

/** Whether Polemic shows its "How is Polemic going so far?" card now. */
export async function shouldAskRating(): Promise<boolean> {
  const { status, body } = await accountFeedback(
    "GET",
    "/api/feedback/prompt?app=polemic",
  );
  return status === 200 && (body as { ask?: unknown } | null)?.ask === true;
}
