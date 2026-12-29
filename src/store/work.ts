import { create } from "zustand";
import type { TaskPlace } from "@scholarkit/account-menu";

interface WorkState {
  /**
   * The open project as the list of work in the background names it, the same in every app: by its
   * id in the account, else by an id kept on this computer. Null until it is known.
   */
  place: TaskPlace | null;
  /** What the citation check reads: the open file or every file. */
  checkScope: "file" | "project";
  setCheckScope: (scope: "file" | "project") => void;
}

export const useWorkStore = create<WorkState>((set) => ({
  place: null,
  checkScope: "file",
  setCheckScope: (checkScope) => set({ checkScope }),
}));

/** The open project's place, for work that is about to start. */
export const workPlace = (): TaskPlace =>
  useWorkStore.getState().place ?? { device: "here" };
