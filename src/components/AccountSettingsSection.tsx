import { errorText } from "@/lib/error-text";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useState } from "react";
import { AccountCard } from "@scholarkit/account-menu";
import { SettingsCard } from "@scholarkit/settings";
import { Avatar } from "@/components/AccountParts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { retryGrammar } from "@/lib/grammar-check";
import {
  accountCancelSignIn,
  accountSetServer,
  accountSignIn,
  accountSignOut,
  accountStatus,
  accountUsage,
  type AccountStatus,
} from "@/lib/tauri";
import { useAccountStore } from "@/store/account";
import { cn } from "cn";
import { t } from "@scholarkit/i18n";
import { features, isWeb } from "@/lib/target";
import { pageAddress } from "@scholarkit/account-menu/addresses";

export const DEFAULT_ACCOUNT_SERVER = "https://api.scholarkit.app";
export const PRIVACY_POLICY_URL = "https://scholarkit.app/privacy";

const link = "underline underline-offset-2 hover:text-foreground";
const card = "rounded-xl border bg-card shadow-xs";

/**
 * The Scholarkit account: who is signed in, their plan and usage, and
 * sign-in through the browser. The server sits behind "Use custom
 * server". The token stays in the Rust side and the OS credential
 * store; this page only sees the user.
 */
export function AccountSettingsSection() {
  const [status, setStatus] = useState<AccountStatus | null>(null);
  const [server, setServer] = useState("");
  const [editingServer, setEditingServer] = useState(false);
  const [busy, setBusy] = useState<
    "loading" | "signing-in" | "signing-up" | "saving" | null
  >("loading");
  const [error, setError] = useState<string | null>(null);

  function show(next: AccountStatus) {
    setStatus(next);
    setServer(next.server);
    // The toolbar's avatar follows sign-in and sign-out here.
    useAccountStore.getState().setStatus(next);
  }

  useEffect(() => {
    let live = true;
    accountStatus()
      .then((s) => live && show(s))
      .catch((e) => live && setError(errorText(e)))
      .finally(() => live && setBusy(null));
    // A sign-in still waiting for the browser keeps going when the page
    // closes (it times out on its own); reopening the page shows the result.
    return () => {
      live = false;
    };
  }, []);

  async function run(kind: NonNullable<typeof busy>, action: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const saveServer = () =>
    run("saving", async () => {
      show(await accountSetServer(server));
      setEditingServer(false);
    });

  const signIn = (createAccount: boolean) =>
    run(createAccount ? "signing-up" : "signing-in", async () => {
      await accountSignIn(createAccount);
      show(await accountStatus());
      retryGrammar();
    });

  /** The card says why it failed. In the browser, signing out leaves for the sign-in page. */
  const signOut = async () => {
    await accountSignOut();
    show(await accountStatus());
  };

  /** A page of the account, on its own host; the desktop app opens it in the browser. */
  const openAccountPage = (path: string) => {
    if (isWeb) window.location.assign(pageAddress(path));
    else if (status) void openUrl(pageAddress(path, status.server));
  };

  // An empty field means Polemic's online services.
  const typedServer = server.trim().replace(/\/+$/, "") || DEFAULT_ACCOUNT_SERVER;
  const serverChanged = status !== null && typedServer !== status.server;
  const customServer = status !== null && status.server !== DEFAULT_ACCOUNT_SERVER;
  const waiting = busy === "signing-in" || busy === "signing-up";

  let body;
  if (busy === "loading") {
    body = (
      <p className="py-3 text-sm text-muted-foreground">
        {t("Checking your account…")}
      </p>
    );
  } else if (waiting) {
    body = (
      <div className="flex items-center gap-3 py-3">
        <Avatar />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{t("Waiting for the browser…")}</p>
          <p className="text-xs text-muted-foreground">
            {busy === "signing-up"
              ? t("Create your account there and choose Allow. Then come back here.")
              : t("Sign in there and choose Allow. Then come back here.")}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void accountCancelSignIn()}>
          {t("Cancel")}
        </Button>
      </div>
    );
  } else if (status?.signedIn) {
    const user = status.user;
    body = (
      <AccountCard
        account={
          user && {
            name: user.name,
            email: user.email,
            photo: status.avatar ?? user.image,
          }
        }
        plan={user?.plan}
        loadUsage={user?.plan ? accountUsage : undefined}
        problem={status.problem}
        external={!isWeb}
        onManage={() => openAccountPage("/account")}
        onUpgrade={openAccountPage}
        upgradeDialog={isWeb || status.server === DEFAULT_ACCOUNT_SERVER}
        openLink={isWeb ? undefined : (url) => void openUrl(url)}
        onSignOut={signOut}
      />
    );
  } else {
    body = (
      <div className="flex items-center gap-3 py-3">
        <Avatar />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{t("Not signed in")}</p>
          <p className="text-xs text-muted-foreground">
            {status?.problem ??
              t("Sign in for review links, grammar checking and cloud compile.")}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={busy !== null || serverChanged}
          onClick={() => void signIn(true)}
        >
          {t("Create account")}
        </Button>
        <Button
          size="sm"
          disabled={busy !== null || serverChanged}
          onClick={() => void signIn(false)}
        >
          {t("Sign in")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <SettingsCard title={t("Scholarkit account")}>
        <div aria-live="polite">{body}</div>
      </SettingsCard>

      {status?.signedIn && busy === null && (
        <p className="px-1 text-xs text-muted-foreground">
          {t(
            "On your account page you can change your plan, see your signed-in devices, download your data or delete your account.",
          )}
          {status.server === DEFAULT_ACCOUNT_SERVER && (
            <>
              {" "}
              <button
                type="button"
                className={link}
                onClick={() => void openUrl(PRIVACY_POLICY_URL)}
              >
                {t("Privacy policy")}
              </button>
            </>
          )}
        </p>
      )}

      {!features.desktopAccount ? null : editingServer ? (
        <section className={cn(card, "px-4 py-3")}>
          <label className="text-sm font-medium" htmlFor="account-server">
            {t("Server")}
          </label>
          <div className="mt-2 flex gap-2">
            <Input
              id="account-server"
              autoFocus
              placeholder={DEFAULT_ACCOUNT_SERVER}
              value={server}
              disabled={waiting}
              onChange={(e) => setServer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && serverChanged) void saveServer();
                if (e.key === "Escape" && status) {
                  setServer(status.server);
                  setEditingServer(false);
                }
              }}
            />
            <Button
              variant="outline"
              size="sm"
              disabled={!serverChanged || busy !== null}
              onClick={() => void saveServer()}
            >
              {t("Save")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy === "saving"}
              onClick={() => {
                if (status) setServer(status.server);
                setEditingServer(false);
              }}
            >
              {t("Cancel")}
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              "Your organization’s own Scholarkit server. Leave it empty for Scholarkit’s online services. Changing it signs you out.",
            )}
          </p>
        </section>
      ) : (
        status !== null && (
          <p className="px-1 text-xs text-muted-foreground">
            {customServer && <>{t("Server: {server} ·", { server: status.server })} </>}
            <button
              type="button"
              className={link}
              disabled={busy !== null}
              onClick={() => {
                if (customServer) setServer(status.server);
                else setServer("");
                setEditingServer(true);
              }}
            >
              {customServer ? t("Change server") : t("Use custom server")}
            </button>
          </p>
        )
      )}

      {error && <p className="px-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
