import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { ROLE_LABELS } from "@/components/ShareParts";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Share } from "@/hooks/useShare";
import {
  shareMembers,
  shareTeam,
  shareUnshareTeam,
  type InviteRole,
} from "@/lib/tauri";
import { t } from "@scholarkit/i18n";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase() ?? "")
    .join("");

/**
 * The teams the project is shared with, for its owner: each with the role everyone in it gets,
 * and a way to share it with another team they are in. Hidden when they are in no team.
 */
export function ShareTeams({ share }: { share: Share }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState("");
  const [role, setRole] = useState<InviteRole>("editor");
  const { dir, people } = share;
  if (!dir || !people) return null;
  const teams = people.teams ?? [];
  const shareable = (people.shareTeams ?? []).filter(
    (team) => !teams.some((shared) => shared.id === team.id),
  );
  if (teams.length === 0 && shareable.length === 0) return null;
  const chosen = shareable.find((team) => team.id === picked) ?? shareable[0];

  const run = (key: string, action: () => Promise<unknown>) =>
    share.attempt(async () => {
      setBusy(key);
      try {
        await action();
        share.setPeople(await shareMembers(dir));
      } finally {
        setBusy(null);
      }
    });

  return (
    <section className="space-y-2.5">
      <h3 className="text-sm font-medium">{t("Teams")}</h3>
      {chosen && (
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void run("share", () => shareTeam(dir, chosen.id, role)).then(() =>
              setPicked(""),
            );
          }}
        >
          <Select value={chosen.id} onValueChange={setPicked}>
            <SelectTrigger
              className="h-7 min-w-0 flex-1 text-xs"
              aria-label={t("Team to share with")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {shareable.map((team) => (
                <SelectItem key={team.id} value={team.id}>
                  {team.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={role} onValueChange={(v) => setRole(v as InviteRole)}>
            <SelectTrigger
              className="h-7 text-xs"
              aria-label={t("Role everyone in the team gets")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="editor">{ROLE_LABELS.editor}</SelectItem>
              <SelectItem value="commenter">{ROLE_LABELS.commenter}</SelectItem>
            </SelectContent>
          </Select>
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="h-7"
            disabled={busy !== null}
          >
            {busy === "share" ? <Loader2 className="animate-spin" /> : t("Share")}
          </Button>
        </form>
      )}
      {teams.length > 0 && (
        <ul className="space-y-2.5 pt-1">
          {teams.map((team) => (
            <li key={team.id} className="flex items-center gap-2.5">
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-md bg-foreground text-[10px] font-semibold text-background"
                aria-hidden
              >
                {initials(team.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium">{team.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {team.memberCount === 1
                    ? t("Team · 1 person")
                    : t("Team · {count} people", { count: team.memberCount })}
                </span>
              </span>
              <Select
                value={team.role}
                disabled={busy !== null}
                onValueChange={(v) =>
                  void run(team.id, () => shareTeam(dir, team.id, v as InviteRole))
                }
              >
                <SelectTrigger
                  className="h-7 w-32 text-xs"
                  aria-label={t("What {name} can do", { name: team.name })}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectItem value="editor">{ROLE_LABELS.editor}</SelectItem>
                  <SelectItem value="commenter">{ROLE_LABELS.commenter}</SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t("Stop sharing with {name}", { name: team.name })}
                title={t("Stop sharing with the team")}
                disabled={busy !== null}
                onClick={() => void run(team.id, () => shareUnshareTeam(dir, team.id))}
              >
                {busy === team.id ? <Loader2 className="animate-spin" /> : <X />}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        {t("Everyone in the team opens the project, and people who join later too.")}
      </p>
    </section>
  );
}
