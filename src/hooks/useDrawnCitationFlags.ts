import type { EditorView } from "@codemirror/view";
import { useEffect, type RefObject } from "react";
import {
  citationFlagField,
  setCitationFlags,
  useCitationFlags,
} from "@/lib/citation-marks";

/**
 * Draws the marks of the check in the open file: set again when the file's
 * text is loaded anew (`docVersion`), after which the editor carries them
 * along.
 */
export function useDrawnCitationFlags(
  viewRef: RefObject<EditorView | null>,
  file: string | null,
  docVersion: number,
) {
  const flags = useCitationFlags((s) => (file === null ? undefined : s.flags[file]));
  const keys = useCitationFlags((s) => (file === null ? undefined : s.keys[file]));
  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.field(citationFlagField, false) === undefined) return;
    const drawn = flags ?? [];
    // A key that the panel marks as well is marked once.
    const others = (keys ?? []).filter(
      (key) => !drawn.some((flag) => flag.from === key.from && flag.to === key.to),
    );
    view.dispatch({ effects: setCitationFlags.of([...drawn, ...others]) });
  }, [viewRef, flags, keys, docVersion]);
}
