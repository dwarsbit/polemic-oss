import type { SupportMessage } from "@scholarkit/account-menu";
import { accountSupport } from "@/lib/tauri";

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
