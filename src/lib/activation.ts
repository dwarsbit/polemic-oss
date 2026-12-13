import { reportActivation } from "@/lib/support";
import { useEditorStore } from "@/store/editor";

// Polemic's first real step, for the activation numbers on the admins' Insights page: a
// successful compile after the text changed. A compile of a project as it opened, such as an
// untouched template, doesn't count.

/** Whether the text changed since the project opened. */
let edited = false;

useEditorStore.subscribe((state, before) => {
  // A file opening bumps docVersion; an edit changes the content alone.
  if (state.content !== before.content && state.docVersion === before.docVersion)
    edited = true;
});

/** Another project opened: its text hasn't changed yet. */
export function projectOpened() {
  edited = false;
}

/** A compile succeeded: Polemic's first real step when the text changed. */
export function compiled() {
  if (edited) void reportActivation();
}
