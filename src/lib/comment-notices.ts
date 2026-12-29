/**
 * Tells the others on a project in the account that a comment was written or resolved, so it
 * shows in their notifications. The server reads the comment from the project itself; while it
 * hasn't arrived there yet the server answers 404, and this asks again a few times.
 */

import { accountTasks } from "@/lib/tauri";
import { useWorkStore } from "@/store/work";

/** How long to wait before each try: the comment is saved and synced first. */
const WAITS_MS = [2_000, 8_000, 30_000];

export function tellOfComment(id: string, what: "added" | "resolved") {
  const project = useWorkStore.getState().place?.project;
  // Only on this computer: nobody to tell.
  if (!project) return;
  const path = `/api/projects/${encodeURIComponent(project)}/comments/${encodeURIComponent(id)}/notice`;
  void (async () => {
    for (const wait of WAITS_MS) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      try {
        const { status } = await accountTasks("POST", path, { what });
        if (status !== 404) return;
      } catch {
        // Offline or signed out: a notification is not worth an error.
        return;
      }
    }
  })();
}
