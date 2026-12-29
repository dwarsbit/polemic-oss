/**
 * Polemic's work in the background (TaskTray in @scholarkit/account-menu): how to reach the
 * account's list, and how each result opens in the project it belongs to.
 */

import {
  dismissTask,
  samePlace,
  taskResult,
  type TaskInfo,
  type TaskServer,
} from "@scholarkit/account-menu";
import { pageAddress } from "@scholarkit/account-menu/addresses";
import { t } from "@scholarkit/i18n";
import { openUrl } from "@tauri-apps/plugin-opener";
import { allFiles, openDraft } from "@/lib/drafts/run";
import { runPanelCommand } from "@/lib/panel-commands";
import { accountTasks } from "@/lib/tauri";
import { isWeb } from "@/lib/target";
import { useAccountStore } from "@/store/account";
import { useProjectStore } from "@/store/project";
import { useWorkStore } from "@/store/work";

/** Opens a page of Scholarkit, named by its path, in the browser. */
export function openPage(path: string) {
  if (isWeb) window.open(pageAddress(path), "_blank", "noopener");
  else {
    const server = useAccountStore.getState().status?.server;
    if (server) void openUrl(pageAddress(path, server));
  }
}

/** The server's refusal, with its code: the assistant has its own words for some. */
class TaskError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const taskServer: TaskServer = {
  live: isWeb,
  call: async (method, path, json) => {
    const { status, body } = await accountTasks(method, path, json);
    if (status >= 200 && status < 300) return body;
    const { error, message } = (body ?? {}) as { error?: unknown; message?: unknown };
    throw new TaskError(
      typeof error === "string" ? error : "error",
      typeof message === "string" && message
        ? message
        : status === 401
          ? t("Sign in to your Scholarkit account.")
          : t("The server answered {status}. Try again.", { status }),
    );
  },
};

/** Opens a result in the open project; false when it belongs to another. */
export async function openTask(task: TaskInfo): Promise<boolean> {
  const { place, setCheckScope } = useWorkStore.getState();
  if (!place || !samePlace(task.place, place)) return false;
  switch (task.kind) {
    case "draft-talk":
    case "draft-poster":
      await openDraft(await taskResult(task.id));
      await dismissTask(task.id);
      return true;
    case "citations": {
      const store = useProjectStore.getState();
      const { path } = task.place;
      const there = path !== undefined && allFiles(store.files).includes(path);
      if (there && path !== store.activeFile) await store.openFile(path);
      setCheckScope(there ? "file" : "project");
      runPanelCommand("show-citation-check");
      return true;
    }
    default:
      return false;
  }
}
