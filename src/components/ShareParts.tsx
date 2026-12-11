import { sharingOffer, useUpgrade } from "@scholarkit/account-menu";
import { reviewLinksOffer } from "@/lib/upgrade-offers";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Check, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { STEP_LABELS, formatShareDate, type Share } from "@/hooks/useShare";
import { shareInvite, shareMembers, type InviteRole } from "@/lib/tauri";
import { features, isWeb } from "@/lib/target";
import { useAccountStore } from "@/store/account";
import { useLinkStore } from "@/store/link";
import { useSettingsStore } from "@/store/settings";
import { cn } from "cn";
import { t } from "@scholarkit/i18n";
import { pageAddress } from "@scholarkit/account-menu/addresses";

export const ROLE_LABELS: Record<InviteRole | "viewer", string> = {
  editor: t("Can edit"),
  commenter: t("Can comment"),
  viewer: t("Can view"),
};

const link = "underline underline-offset-2 hover:text-foreground";

/** A plain check: the server says what it refuses. */
const looksLikeEmail = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/** True for a moment after `mark()`: a copy button says "Copied". */
export function useCopied<T = true>(): [T | null, (what: T) => void] {
  const [copied, setCopied] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return [
    copied,
    (what) => {
      setCopied(what);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), 2000);
    },
  ];
}

/** Invites someone by email, to edit or to comment. */
/** On Free the owner can't invite anyone new: the plans instead of the form. Members already in stay. */
function InviteLocked({ share }: { share: Share }) {
  const account = useAccountStore((s) => s.status);
  const upgrade = useUpgrade();
  // A plan that allows some people is Plus: the next step is Pro.
  const counted = share.people?.people;
  const onPlus = (counted?.limit ?? 0) > 0;
  const openPlans = () => {
    if (upgrade) upgrade(sharingOffer({ plan: onPlus ? "plus" : null }));
    else if (isWeb) window.location.assign(pageAddress("/account#plan"));
    else if (account) void openUrl(pageAddress("/account#plan", account.server));
  };
  return (
    <button
      type="button"
      className="flex w-full items-start gap-1.5 rounded-md border border-tint-edge bg-muted px-2 py-1.5 text-left text-xs text-tint-foreground"
      onClick={openPlans}
    >
      <Sparkles className="mt-px size-3 shrink-0" aria-hidden />
      <span>
        {onPlus && counted ? (
          <>
            <span className="font-medium">
              {t("{count} of {limit} people", {
                count: counted.count,
                limit: counted.limit ?? 0,
              })}
            </span>
            {". "}
            {t(
              "Plus shares a project with up to {limit} people, invites included. Pro has no limit.",
              { limit: counted.limit ?? 0 },
            )}
          </>
        ) : share.people && share.people.members.length > 0 ? (
          t(
            "The people in this project keep their access. To invite someone new, move to Plus or Pro.",
          )
        ) : (
          t(
            "Sharing comes with Plus and Pro. The people you invite can be on any plan.",
          )
        )}{" "}
        <span className="font-medium">{t("See plans")}</span>
      </span>
    </button>
  );
}

export function InviteForm({ share }: { share: Share }) {
  if (share.people?.canInvite === false) return <InviteLocked share={share} />;
  return <InviteFields share={share} />;
}

function InviteFields({ share }: { share: Share }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InviteRole>("editor");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { dir } = share;
  const counted = share.people?.people;

  const invite = () =>
    share.attempt(async () => {
      if (!dir) return;
      const address = email.trim();
      setSentTo(null);
      setBusy(true);
      try {
        await shareInvite(dir, address, role);
        setEmail("");
        setSentTo(address);
        share.setPeople(await shareMembers(dir));
      } finally {
        setBusy(false);
      }
    });

  return (
    <div className="space-y-1.5">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && looksLikeEmail(email)) void invite();
        }}
      >
        <Input
          type="email"
          className="h-7 min-w-0 flex-1 text-xs"
          placeholder="name@university.edu"
          aria-label={t("Email address to invite")}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setSentTo(null);
          }}
        />
        <Select value={role} onValueChange={(v) => setRole(v as InviteRole)}>
          <SelectTrigger className="h-7 text-xs" aria-label={t("What they can do")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="editor">{ROLE_LABELS.editor}</SelectItem>
            <SelectItem value="commenter">{ROLE_LABELS.commenter}</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" size="sm" disabled={busy || !looksLikeEmail(email)}>
          {busy && <Loader2 className="size-3 animate-spin" />}
          {t("Invite")}
        </Button>
      </form>
      {sentTo && (
        <p
          className="flex items-center gap-1 text-xs text-muted-foreground"
          role="status"
        >
          <Check className="size-3 text-success" />
          {t("Invite sent to {sentTo}", { sentTo })}
        </p>
      )}
      {counted && counted.limit !== null && counted.limit > 0 && (
        <p className="text-xs text-muted-foreground">
          {t("{count} of {limit} people, invites included", {
            count: counted.count,
            limit: counted.limit,
          })}
        </p>
      )}
    </div>
  );
}

/** When the project was published last, with Publish again. */
export function PublishedLine({
  share,
  className,
}: {
  share: Share;
  className?: string;
}) {
  const { latest, step } = share;
  if (!latest && !step) return null;
  return (
    <p className={cn("text-xs text-muted-foreground", className)} role="status">
      {step ? (
        <span className="inline-flex items-center gap-1.5">
          <Loader2 className="size-3 animate-spin" />
          {STEP_LABELS[step]}
        </span>
      ) : (
        latest && (
          <>
            {t("Last published {formatShareDate}", {
              formatShareDate: formatShareDate(latest.createdAt),
            })}
            {latest.pdf === null ? t(", without a PDF: compile first.") : "."}{" "}
            <button
              type="button"
              className={cn(link, "text-foreground")}
              onClick={() => void share.publish()}
            >
              {t("Publish again")}
            </button>
          </>
        )
      )}
    </p>
  );
}

/** What went wrong, with the plans where a plan is the way out. */
export function ShareProblem({ share }: { share: Share }) {
  const { error, accountPage } = share;
  const upgrade = useUpgrade();
  if (error === null || error.kind === "signedOut") return null;
  return (
    <p className="text-xs text-destructive" role="alert">
      {error.message}
      {(error.kind === "planRequired" || error.kind === "limitReached") &&
        accountPage && (
          <>
            {" "}
            <button
              type="button"
              className={link}
              onClick={() =>
                upgrade && error.kind === "limitReached"
                  ? upgrade(reviewLinksOffer())
                  : void openUrl(accountPage)
              }
            >
              {t("See plans")}
            </button>
          </>
        )}
    </p>
  );
}

/** Why the project isn't in sync, with a way out; nothing while it is. */
export function SyncNotice({ share }: { share: Share }) {
  const openSettings = useSettingsStore((s) => s.openSettings);
  const status = share.linkStatus;
  if (!features.localFiles || !share.shared || !status) return null;
  if (status.kind === "synced" || status.kind === "syncing") return null;
  return (
    <p className="rounded-md bg-warning/10 px-3 py-2 text-xs" role="status">
      {status.kind === "offline"
        ? t("You're offline. Your changes sync when you're back online.")
        : status.kind === "signedOut"
          ? t("Sign in to keep this project in sync.")
          : status.message}{" "}
      {status.kind === "signedOut" ? (
        <button type="button" className={link} onClick={() => openSettings("account")}>
          {t("Sign in")}
        </button>
      ) : (
        <button
          type="button"
          className={link}
          onClick={() => void useLinkStore.getState().syncNow()}
        >
          {t("Try again")}
        </button>
      )}
    </p>
  );
}

/** Before sharing: what it gives, and the one step that starts it. */
export function ShareStart({ share }: { share: Share }) {
  const openSettings = useSettingsStore((s) => s.openSettings);
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        {t(
          "Work on this project with co-authors, send reviewers a link and open it in your browser.",
        )}
        {share.signedOut && ` ${t("Sharing needs a free Scholarkit account.")}`}
      </p>
      {share.signedOut ? (
        <Button size="sm" onClick={() => openSettings("account")}>
          {t("Sign in")}
        </Button>
      ) : (
        <Button
          size="sm"
          disabled={share.step !== null}
          onClick={() => void share.share()}
        >
          {share.step === "sharing" && <Loader2 className="size-3 animate-spin" />}
          {t("Share project")}
        </Button>
      )}
    </div>
  );
}

/** A step that takes something away, asked once more before it happens. */
export function Confirm({
  children,
  action,
  busy,
  onConfirm,
  onCancel,
}: {
  children: ReactNode;
  /** The button's label: the action by name. */
  action: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{children}</p>
      <div className="flex gap-2">
        <Button size="sm" variant="destructive" disabled={busy} onClick={onConfirm}>
          {busy && <Loader2 className="size-3 animate-spin" />}
          {action}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {t("Cancel")}
        </Button>
      </div>
    </div>
  );
}

/** Asks someone invited whether to leave, then leaves. */
export function LeaveConfirm({
  share,
  onCancel,
}: {
  share: Share;
  onCancel: () => void;
}) {
  const owner = share.info?.owner?.name;
  return (
    <Confirm
      action={t("Leave project")}
      busy={share.busy === "leave"}
      onConfirm={() => void share.leave()}
      onCancel={onCancel}
    >
      {owner ? t("Leave {owner}’s project?", { owner }) : t("Leave this project?")}{" "}
      {features.localFiles
        ? t("Your copy stays on this computer and no longer gets changes.")
        : t("You no longer see it in your projects.")}{" "}
      {owner
        ? t("Only {owner} can invite you again.", { owner })
        : t("Only the owner can invite you again.")}
    </Confirm>
  );
}
