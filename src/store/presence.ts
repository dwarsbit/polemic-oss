import type { LiveConnection } from "@scholarkit/collab";
import { create } from "zustand";

/** Someone else in the open project (the browser build's live sync). */
export interface Peer {
  /** Their connection; one person in two tabs is two peers. */
  clientId: number;
  /** Their account, as the server vouches for it. */
  userId: string;
  name: string;
  /** Their profile photo, as the server vouches for it; null when none. */
  photo?: string | null;
  color: string;
  /** The file they have open, or null. */
  file: string | null;
  /** Their cursor in that file, as offsets into `text`; null when unknown. */
  selection: { anchor: number; head: number } | null;
  /** The file's text the offsets point into. */
  text: string | null;
  /** The diagram they have open in the diagram editor, by its path. */
  diagram?: string | null;
}

interface PresenceState {
  peers: Peer[];
  /** Whether the live connection is up; always "connected" on the desktop. */
  connection: LiveConnection;
}

/** Who else is in the open project. Empty on the desktop. */
export const usePresenceStore = create<PresenceState>(() => ({
  peers: [],
  connection: "connected",
}));

type Reporter = (
  file: string | null,
  selection: { anchor: number; head: number; text: string } | null,
) => void;

let reporter: Reporter | null = null;

/** Set while presence is shared (src/lib/live-presence.ts). */
export function setPresenceReporter(r: Reporter | null): void {
  reporter = r;
}

/** Where this window's cursor is: offsets into `text`, the editor's text of `file`. */
export function reportPresence(
  file: string | null,
  selection: { anchor: number; head: number; text: string } | null,
): void {
  reporter?.(file, selection);
}

let diagramReporter: ((path: string | null) => void) | null = null;

/** Set while presence is shared (src/lib/live-presence.ts). */
export function setDiagramReporter(r: ((path: string | null) => void) | null): void {
  diagramReporter = r;
}

/** Which diagram is open in this window's diagram editor; null when none. */
export function reportDiagram(path: string | null): void {
  diagramReporter?.(path);
}
