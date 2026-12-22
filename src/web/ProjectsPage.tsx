import { ProjectsPage, type ProjectsClient } from "@scholarkit/account-menu";
import { unavailablePage } from "@scholarkit/account-menu/addresses";
import { t } from "@scholarkit/i18n";
import { useEffect, useState } from "react";
import { PolemicMark } from "@/components/PolemicLogo";
import { NewProjectForm, NewProjectPage } from "@/components/ProjectsView";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useProjectStore } from "@/store/project";
import { projectPath, signedInAccount } from "@/web/projects";
import { request, type ServerProject } from "@/web/server";
import { addressOf } from "@/web/session";

const at = (id: string) => `/api/projects/${encodeURIComponent(id)}`;

const client: ProjectsClient = {
  projects: async () =>
    (await request<{ projects: ServerProject[] }>("/api/projects?app=polemic"))
      .projects,
  renameProject: (id, name) => request(at(id), { method: "PATCH", json: { name } }),
  deleteProject: (id) => request(at(id), { method: "DELETE" }),
  removeMember: (id, userId) =>
    request(`${at(id)}/members/${encodeURIComponent(userId)}`, { method: "DELETE" }),
};

async function openProject(id: string) {
  try {
    await useProjectStore.getState().openProject(projectPath(id));
  } catch {
    // Deleted or no longer shared since the list was read: the account's page says so.
    window.location.assign(unavailablePage("polemic", id));
  }
}

/** The account's Polemic projects, and New project. The header is the app's own. */
export default function PolemicProjects() {
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => void signedInAccount().then((me) => setUserId(me?.id ?? "")), []);
  if (userId === null) return null;
  return (
    <ProjectsPage
      appName="Polemic"
      kind="project"
      client={client}
      userId={userId}
      mark={<PolemicMark className="size-9" />}
      hrefOf={(id) => addressOf(projectPath(id))}
      onOpen={(id) => void openProject(id)}
      start={<NewProjectPage />}
      dialog={(close) => (
        <Dialog open onOpenChange={(open) => !open && close()}>
          <DialogContent className="sm:max-w-[480px]">
            <DialogHeader>
              <DialogTitle>{t("New Polemic project")}</DialogTitle>
            </DialogHeader>
            <NewProjectForm />
          </DialogContent>
        </Dialog>
      )}
    />
  );
}
